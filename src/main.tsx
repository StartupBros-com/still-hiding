import '@fontsource-variable/libre-franklin'
import '@fontsource/alfa-slab-one'
import '@fontsource-variable/rokkitt'
import './styles.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
