import { createRoot } from 'react-dom/client';
import { initRuntimeFirebaseConfig } from './firebase';
import './index.css';

async function bootstrap() {
  await initRuntimeFirebaseConfig();
  const { default: App } = await import('./App.tsx');
  createRoot(document.getElementById('root')!).render(<App />);
}

void bootstrap();
