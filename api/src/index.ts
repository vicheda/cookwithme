import { CookingSession } from './durable-objects/CookingSession';
import type { Env, ChatRequest, ChatResponse, UserProfile, ConversationMessage, CookingSessionData } from './types/index';

// Export Durable Object
export { CookingSession };

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    
    // Log request for debugging
    console.log(`[${request.method}] ${url.pathname}`, {
      method: request.method,
      pathname: url.pathname,
      searchParams: Object.fromEntries(url.searchParams)
    });
    
    // Add CORS headers
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };
    
    // Handle CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }
    
    // Normalize pathname (remove trailing slashes and handle both /api/chat and /chat)
    let pathname = url.pathname;
    if (pathname.endsWith('/') && pathname.length > 1) {
      pathname = pathname.slice(0, -1);
    }
    
    // Debug endpoint to see what we're receiving
    if (pathname === '/debug' || pathname === '/api/debug') {
      return new Response(JSON.stringify({
        method: request.method,
        pathname: url.pathname,
        normalizedPathname: pathname,
        searchParams: Object.fromEntries(url.searchParams),
        url: url.toString()
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }
    
    // Extract userId from query params
    const userId = url.searchParams.get('userId') || 'default';
    
    // Get Durable Object instance for this user
    const id = env.COOKING_SESSION.idFromName(userId);
    const stub = env.COOKING_SESSION.get(id);
    
    // Route requests - handle /api/chat, /chat, and root chat endpoint
    const isChatEndpoint = pathname === '/api/chat' || 
                          pathname === '/chat' || 
                          pathname.endsWith('/chat') ||
                          (pathname === '/' && request.method === 'POST');
    
    if (isChatEndpoint && request.method === 'POST') {
      try {
        const response = await handleChat(request, env, stub);
        // Clone response and add CORS headers
        const responseData = await response.json();
        return new Response(JSON.stringify(responseData), {
          status: response.status,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      } catch (error) {
        console.error('Chat handler error:', error);
        return new Response(JSON.stringify({ 
          error: 'Internal server error',
          message: error instanceof Error ? error.message : 'Unknown error',
          response: 'Sorry, I encountered an error. Please try again.'
        }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
    }
    
    if (pathname.startsWith('/api/session') || pathname.startsWith('/session')) {
      const response = await stub.fetch(request);
      return new Response(response.body, {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }
    
    // Return 405 for POST requests to wrong endpoints, 404 for others
    if (request.method === 'POST') {
      console.error(`405 Error: POST to ${pathname} is not allowed`);
      return new Response(JSON.stringify({ 
        error: 'Method not allowed',
        message: `POST is not allowed for ${pathname}. Use /api/chat or /chat for chat requests.`,
        response: 'Sorry, I encountered an error. Please try again.',
        receivedPath: pathname,
        receivedMethod: request.method
      }), {
        status: 405,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }
    
    return new Response(JSON.stringify({ 
      message: 'AI Cooking Buddy API',
      endpoints: {
        chat: 'POST /api/chat or POST /chat',
        session: 'GET/POST /api/session or /session'
      },
      receivedPath: pathname,
      receivedMethod: request.method
    }), { 
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }
};

async function handleChat(
  request: Request, 
  env: Env, 
  sessionStub: DurableObjectStub
): Promise<Response> {
  try {
    const body: ChatRequest = await request.json();
    const { message } = body;
    
    if (!message || !message.trim()) {
      throw new Error('Message is required');
    }
    
    // Get user session for context
    const sessionRequest = new Request('http://do/session', { method: 'GET' });
    const sessionResponse = await sessionStub.fetch(sessionRequest);
    
    if (!sessionResponse.ok) {
      throw new Error(`Failed to get session: ${sessionResponse.status}`);
    }
    
    const session: CookingSessionData = await sessionResponse.json();
    
    // Build context-aware system prompt
    const systemPrompt = buildSystemPrompt(session.profile);
    
    // Prepare messages for AI
    const messages: ConversationMessage[] = [
      { role: 'system', content: systemPrompt },
      ...session.conversationHistory.slice(-6), // Last 3 exchanges
      { role: 'user', content: message }
    ];
    
    // Check if AI binding exists
    if (!env.AI) {
      throw new Error('AI binding is not configured. Please check your wrangler.toml file.');
    }
    
    // Call Workers AI with Llama 3.3
    console.log('Calling AI with messages:', JSON.stringify(messages, null, 2));
    let aiResponse: any;
    try {
      aiResponse = await env.AI.run('@cf/meta/llama-3.3-70b-instruct-fp8-fast', {
        messages: messages,
        max_tokens: 1000,
        temperature: 0.7
      });
      console.log('AI response type:', typeof aiResponse);
      console.log('AI response:', JSON.stringify(aiResponse, null, 2));
    } catch (aiError) {
      console.error('AI call error:', aiError);
      const errorMessage = aiError instanceof Error ? aiError.message : String(aiError);
      throw new Error(`AI service error: ${errorMessage}. Please check that the AI binding is configured correctly and the model name is valid.`);
    }
    
    // Extract response text - Workers AI returns different structures
    let responseText: string;
    if (typeof aiResponse === 'string') {
      responseText = aiResponse;
    } else if (aiResponse && typeof aiResponse === 'object') {
      // Workers AI chat models typically return { response: string }
      // But check for other possible structures
      if ('response' in aiResponse && typeof (aiResponse as any).response === 'string') {
        responseText = (aiResponse as any).response;
      } else if ('text' in aiResponse && typeof (aiResponse as any).text === 'string') {
        responseText = (aiResponse as any).text;
      } else if ('content' in aiResponse && typeof (aiResponse as any).content === 'string') {
        responseText = (aiResponse as any).content;
      } else if ('message' in aiResponse && (aiResponse as any).message?.content) {
        responseText = (aiResponse as any).message.content;
      } else {
        // Log the full response for debugging
        console.error('Unexpected AI response structure:', JSON.stringify(aiResponse, null, 2));
        responseText = 'Sorry, I could not generate a response.';
      }
    } else {
      console.error('Unexpected AI response type:', typeof aiResponse, aiResponse);
      responseText = 'Sorry, I could not generate a response.';
    }
    
    if (!responseText || responseText.trim().length === 0) {
      throw new Error('AI returned empty response');
    }
    
    // Update conversation history in Durable Object
    const updatedHistory: ConversationMessage[] = [
      ...session.conversationHistory,
      { role: 'user' as const, content: message },
      { role: 'assistant' as const, content: responseText }
    ].slice(-10); // Keep last 5 exchanges
    
    const updateRequest = new Request('http://do/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        conversationHistory: updatedHistory
      })
    });
    
    await sessionStub.fetch(updateRequest);
    
    // Return response
    const response: ChatResponse = {
      response: responseText,
      timestamp: Date.now()
    };
    
    return Response.json(response);
  } catch (error) {
    console.error('Error in handleChat:', error);
    throw error; // Re-throw to be caught by outer handler
  }
}

function buildSystemPrompt(profile: UserProfile): string {
  let prompt = `You are a helpful cooking assistant. You help users find recipes, provide step-by-step cooking instructions, answer cooking questions, and suggest ingredient substitutions.`;
  
  if (profile.dietaryRestrictions.length > 0) {
    prompt += ` The user follows these dietary restrictions: ${profile.dietaryRestrictions.join(', ')}.`;
  }
  
  if (profile.allergies.length > 0) {
    prompt += ` CRITICAL: The user is allergic to: ${profile.allergies.join(', ')}. NEVER suggest recipes containing these ingredients.`;
  }
  
  prompt += ` The user's cooking skill level is ${profile.skillLevel}.`;
  
  if (profile.preferredCuisines.length > 0) {
    prompt += ` They enjoy ${profile.preferredCuisines.join(', ')} cuisine.`;
  }
  
  prompt += ` Keep responses conversational, encouraging, and practical. Format recipes clearly with ingredients and numbered steps.`;
  
  return prompt;
}