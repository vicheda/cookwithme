import { useState, useEffect, useRef, type FormEvent } from 'react';
import type { Message, ChatResponse } from '../types';
import VoiceInput from './VoiceInput';

interface ChatInterfaceProps {
  userId: string;
  apiUrl?: string;
}

export default function ChatInterface({ userId, apiUrl = '/api' }: ChatInterfaceProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };
  
  useEffect(() => {
    scrollToBottom();
  }, [messages]);
  
  const sendMessage = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!input.trim() || loading) return;
    
    const userMessage: Message = { 
      role: 'user', 
      content: input,
      timestamp: Date.now()
    };
    
    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setLoading(true);
    
    try {
      const response = await fetch(`${apiUrl}/chat?userId=${userId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          message: input,
          userId 
        })
      });
      
      const data: ChatResponse = await response.json();
      
      if (!response.ok) {
        // Try to extract error message from response
        const errorMsg = data.response || (data as any).message || (data as any).error || `HTTP error! status: ${response.status}`;
        console.error('API error:', errorMsg, data);
        throw new Error(errorMsg);
      }
      
      const assistantMessage: Message = { 
        role: 'assistant', 
        content: data.response || 'Sorry, I could not generate a response.',
        timestamp: data.timestamp || Date.now()
      };
      
      setMessages(prev => [...prev, assistantMessage]);
    } catch (error) {
      console.error('Error:', error);
      const errorMessage: Message = { 
        role: 'assistant', 
        content: error instanceof Error ? error.message : 'Sorry, I encountered an error. Please try again.',
        timestamp: Date.now()
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setLoading(false);
    }
  };
  
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      <header style={{ padding: '1rem', background: '#454B1B', color: 'white' }}>
        <p style={{ margin: '0.5rem 0 0 0', fontSize: '0.875rem', opacity: 0.9 }}>
          Your personal cooking assistant
        </p>
      </header>
      
      <div style={{ 
        flex: 1, 
        overflow: 'auto', 
        padding: '1rem',
        background: '#f9fafb'
      }}>
        {messages.length === 0 && (
          <div style={{ 
            textAlign: 'center', 
            padding: '2rem',
            color: '#6b7280' 
          }}>
            <p>👋 Hi! I'm Cooking with Me, your personal cooking assistant.</p>
            <p>Ask me about recipes, cooking techniques, or meal planning!</p>
          </div>
        )}
        
        {messages.map((msg, idx) => (
          <div 
            key={idx}
            style={{
              marginBottom: '1rem',
              padding: '0.75rem 1rem',
              borderRadius: '12px',
              background: msg.role === 'user' ? '#3b82f6' : 'white',
              color: msg.role === 'user' ? 'white' : '#1f2937',
              marginLeft: msg.role === 'user' ? 'auto' : '0',
              marginRight: msg.role === 'user' ? '0' : 'auto',
              maxWidth: '75%',
              boxShadow: '0 1px 2px rgba(0,0,0,0.1)'
            }}
          >
            <div style={{ 
              fontSize: '0.75rem', 
              opacity: 0.8,
              marginBottom: '0.25rem'
            }}>
              {msg.role === 'user' ? '👤 You' : '👨‍🍳 Cooking with Me'}
            </div>
            <div style={{ whiteSpace: 'pre-wrap' }}>{msg.content}</div>
          </div>
        ))}
        
        {loading && (
          <div style={{ 
            padding: '0.75rem',
            color: '#6b7280',
            fontStyle: 'italic'
          }}>
            🤔 Thinking...
          </div>
        )}
        
        <div ref={messagesEndRef} />
      </div>
      
      <form 
        onSubmit={sendMessage} 
        style={{ 
          padding: '1rem', 
          borderTop: '1px solid #e5e7eb',
          background: 'white'
        }}
      >
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask me anything about cooking..."
            disabled={loading}
            style={{
              flex: 1,
              padding: '0.75rem 1rem',
              borderRadius: '12px',
              border: '1px solid #d1d5db',
              fontSize: '1rem',
              outline: 'none'
            }}
          />
          <VoiceInput 
            onTranscript={(transcript) => setInput(transcript)}
            disabled={loading}
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            style={{
              padding: '0.75rem 1.5rem',
              borderRadius: '12px',
              background: loading || !input.trim() ? '#9ca3af' : '#f97316',
              color: 'white',
              border: 'none',
              cursor: loading || !input.trim() ? 'not-allowed' : 'pointer',
              fontWeight: '600',
              fontSize: '1rem'
            }}
          >
            Send
          </button>
        </div>
      </form>
    </div>
  );
}