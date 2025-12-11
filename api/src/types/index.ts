// Environment bindings
export interface Env {
    AI: Ai;
    COOKING_SESSION: DurableObjectNamespace;
  }
  
  // Request/Response types
  export interface ChatRequest {
    message: string;
    userId: string;
    context?: ConversationMessage[];
  }
  
  export interface ChatResponse {
    response: string;
    timestamp: number;
  }
  
  // Conversation types
  export interface ConversationMessage {
    role: 'user' | 'assistant' | 'system';
    content: string;
  }
  
  // User profile types
  export interface UserProfile {
    dietaryRestrictions: string[];
    allergies: string[];
    skillLevel: 'beginner' | 'intermediate' | 'advanced';
    preferredCuisines: string[];
    spicePreference: 'mild' | 'medium' | 'spicy';
  }
  
  // Session types
  export interface CookingSessionData {
    profile: UserProfile;
    currentRecipe: Recipe | null;
    conversationHistory: ConversationMessage[];
    pantry: PantryItem[];
  }
  
  export interface Recipe {
    id: string;
    name: string;
    ingredients: string[];
    steps: string[];
    prepTime: number;
    cookTime: number;
    servings: number;
  }
  
  export interface PantryItem {
    item: string;
    quantity: number;
    unit: string;
    expiresAt?: string;
  }
  
  export interface RecipeHistoryEntry {
    recipe: Recipe;
    cookedAt: string;
    rating?: number;
    notes?: string;
  }