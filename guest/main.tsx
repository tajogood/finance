import {boot} from './runtime/store'
import {createRoot} from "react-dom/client"
import Page from "./runtime/page"
import "./runtime/globals.css"
void boot().finally(()=>createRoot(document.getElementById("root")!).render(<Page/>))
