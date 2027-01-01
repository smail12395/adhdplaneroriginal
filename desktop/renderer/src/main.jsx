import React from 'react';
import { createRoot } from 'react-dom/client';
import './auth.css';
import './workspace.css';
import { installRendererDiagnostics } from './diagnostics.js';
import App from './App.jsx';
installRendererDiagnostics();
createRoot(document.getElementById('root')).render(<App />);
