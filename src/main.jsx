import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import '@fontsource-variable/noto-sans-devanagari'
import './index.css'
import App from './App.jsx'
import { BrowserRouter } from 'react-router-dom'
import { ThemeProvider } from './contexts/ThemeContext.jsx'
import { AuthProvider } from './contexts/AuthContext.jsx'
import { TransactionProvider } from './contexts/TransactionContext.jsx'
import { InsightsProvider } from './contexts/InsightsContext.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ThemeProvider>
      <AuthProvider>
        <TransactionProvider>
          <InsightsProvider>
            <BrowserRouter>
              <App />
            </BrowserRouter>
          </InsightsProvider>
        </TransactionProvider>
      </AuthProvider>
    </ThemeProvider>
  </StrictMode>,
)
