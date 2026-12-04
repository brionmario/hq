import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// The small amount of CSS the behaviours themselves need. The look is all in styles.css.
import '@ui-sdk/core/layer.css'
import './styles.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
