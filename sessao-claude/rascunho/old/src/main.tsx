import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles/fonts.css';
import './styles/base.css';
import './styles/operacao.css';
import './styles/analiticos.css';
import './styles/administracao.css';
import './styles/mobile.css';
import './styles/mobile-operacao.css';
import './styles/mobile-analiticos.css';
import './styles/mobile-administracao.css';
import './styles/app.css';
import './styles/plataforma.css';
import './styles/usuarios.css';
import './styles/grupos.css';
import './styles/comercial.css';

createRoot(document.getElementById('app')!).render(<StrictMode><App /></StrictMode>);
