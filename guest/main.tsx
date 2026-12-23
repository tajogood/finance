import { boot, pendingWrites } from "./runtime/store";
import { createRoot } from "react-dom/client";
import Page from "./runtime/page";
import "./runtime/globals.css";

const root = createRoot(document.getElementById("root")!);
async function start() {
  root.render(<main>기록 불러오는 중…</main>);
  try {
    await boot();
    window.addEventListener("beforeunload", (e) => {
      if (pendingWrites()) {
        e.preventDefault();
        e.returnValue = true;
      }
    });
    root.render(<Page />);
  } catch {
    root.render(
      <main>
        기록을 불러오지 못했습니다. <button onClick={start}>다시 시도</button>
      </main>,
    );
  }
}
void start();
