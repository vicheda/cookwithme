import type { 
  CookingSessionData, 
  UserProfile, 
  Recipe,
  RecipeHistoryEntry,
  PantryItem 
} from '../types/index';
  
  export class CookingSession implements DurableObject {
    private state: DurableObjectState;
    private env: any;
    
    constructor(state: DurableObjectState, env: any) {
      this.state = state;
      this.env = env;
    }
    
    async fetch(request: Request): Promise<Response> {
      const url = new URL(request.url);
      
      try {
        switch (true) {
          case url.pathname === '/session' && request.method === 'GET':
            return await this.getSession();
            
          case url.pathname === '/session' && request.method === 'POST':
            return await this.updateSession(request);
            
          case url.pathname === '/history' && request.method === 'GET':
            return await this.getHistory();
            
          case url.pathname === '/history' && request.method === 'POST':
            return await this.addToHistory(request);
            
          case url.pathname === '/pantry' && request.method === 'GET':
            return await this.getPantry();
            
          case url.pathname === '/pantry' && request.method === 'POST':
            return await this.updatePantry(request);
            
          default:
            return new Response('Not found', { status: 404 });
        }
      } catch (error) {
        console.error('Durable Object error:', error);
        return new Response(JSON.stringify({ error: 'Internal error' }), { 
          status: 500,
          headers: { 'Content-Type': 'application/json' }
        });
      }
    }
    
    private async getSession(): Promise<Response> {
      const data = await this.state.storage.get<CookingSessionData>('session');
      
      const sessionData: CookingSessionData = data || {
        profile: {
          dietaryRestrictions: [],
          allergies: [],
          skillLevel: 'beginner',
          preferredCuisines: [],
          spicePreference: 'medium'
        },
        currentRecipe: null,
        conversationHistory: [],
        pantry: []
      };
      
      return Response.json(sessionData);
    }
    
    private async updateSession(request: Request): Promise<Response> {
      const updates: Partial<CookingSessionData> = await request.json();
      const current = await this.state.storage.get<CookingSessionData>('session');
      
      const defaultSession: CookingSessionData = {
        profile: {
          dietaryRestrictions: [],
          allergies: [],
          skillLevel: 'beginner',
          preferredCuisines: [],
          spicePreference: 'medium'
        },
        currentRecipe: null,
        conversationHistory: [],
        pantry: []
      };
      
      const existing = current || defaultSession;
      
      const updated: CookingSessionData = {
        ...existing,
        ...updates,
        profile: { ...existing.profile, ...(updates.profile || {}) }
      };
      
      await this.state.storage.put('session', updated);
      
      return Response.json(updated);
    }
    
    private async getHistory(): Promise<Response> {
      const history = await this.state.storage.get<RecipeHistoryEntry[]>('recipeHistory') || [];
      return Response.json(history);
    }
    
    private async addToHistory(request: Request): Promise<Response> {
      const newEntry: Omit<RecipeHistoryEntry, 'cookedAt'> = await request.json();
      const history = await this.state.storage.get<RecipeHistoryEntry[]>('recipeHistory') || [];
      
      const entry: RecipeHistoryEntry = {
        ...newEntry,
        cookedAt: new Date().toISOString()
      };
      
      history.push(entry);
      await this.state.storage.put('recipeHistory', history);
      
      return Response.json(entry);
    }
    
    private async getPantry(): Promise<Response> {
      const session = await this.state.storage.get<CookingSessionData>('session');
      const pantry = session?.pantry || [];
      return Response.json(pantry);
    }
    
    private async updatePantry(request: Request): Promise<Response> {
      const pantryItems: PantryItem[] = await request.json();
      const session = await this.state.storage.get<CookingSessionData>('session');
      
      if (session) {
        session.pantry = pantryItems;
        await this.state.storage.put('session', session);
      }
      
      return Response.json(pantryItems);
    }
  }