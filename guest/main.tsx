import {createRoot} from "react-dom/client"
import Page from "./runtime/page"
import "./runtime/globals.css"
createRoot(document.getElementById("root")!).render(<Page/>)
