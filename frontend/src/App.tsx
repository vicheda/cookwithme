import { useState, useEffect } from 'react';
import ChatInterface from './components/ChatInterface';

// API URL - use environment variable or default to production worker
const API_URL = import.meta.env.VITE_API_URL || 'https://api.cookwithme.workers.dev';

function App() {
  const [userId, setUserId] = useState<string>('');
  
  useEffect(() => {
    // Get or create userId
    let id = localStorage.getItem('userId');
    if (!id) {
      id = 'user_' + Math.random().toString(36).substring(2, 11);
      localStorage.setItem('userId', id);
    }
    setUserId(id);
  }, []);
  
  if (!userId) {
    return <div>Loading...</div>;
  }
  
  return <ChatInterface userId={userId} apiUrl={API_URL} />;
}

export default App;