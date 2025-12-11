export interface Message {
    role: 'user' | 'assistant';
    content: string;
    timestamp?: number;
  }
  
  export interface UserProfile {
    dietaryRestrictions: string[];
    allergies: string[];
    skillLevel: 'beginner' | 'intermediate' | 'advanced';
    preferredCuisines: string[];
    spicePreference: 'mild' | 'medium' | 'spicy';
  }
  
  export interface ChatResponse {
    response: string;
    timestamp: number;
  }