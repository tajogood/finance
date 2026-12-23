import {fetch as localFetch} from "./guest"
"use client";
import { useState } from "react";
export type Team = {
  id: string;
  name: string;
  role: string;
  people: { email: string; role: string }[];
};
export function Teams({
  teams,
  current,
  switchTo,
  refresh,
  close,
}: {
  teams: Team[];
  current: string;
  switchTo: (id: string) => void;
  refresh: () => Promise<void>;
  close: () => void;
}) {
  const [name, set] = useState(""),
    [email, addr] = useState(""),
    [role, pick] = useState("viewer"),
    [error, say] = useState(""),
    [busy, wait] = useState(false);
  const t = teams.find((x) => x.id === current);
  async function send(body: object) {
    wait(true);
    try {
      const r = await localFetch("/api/teams", {
        method: "POST",
        headers: { "X-Larix": "1", "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) throw Error();
      await refresh();
      set("");
      addr("");
      say("변경 사항이 저장되었습니다.");
    } catch {
      say("관리 권한과 입력값을 확인하세요. 본인 계정은 추가할 수 없습니다.");
    } finally {
      wait(false);
    }
  }
  return (
    <div className="overlay">
      <section role="dialog">
        <div className="line">
          <h2>워크스페이스 관리</h2>
          <button onClick={close}>닫기</button>
        </div>
        <fieldset disabled={busy} className="inset">
          <label>
            현재 공간
            <select value={current} onChange={(e) => switchTo(e.target.value)}>
              <option value="">운영자 공간</option>
              {teams.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name} ·{" "}
                  {x.role === "admin"
                    ? "관리자"
                    : x.role === "viewer"
                      ? "조회"
                      : "편집"}
                </option>
              ))}
            </select>
          </label>
          <p>
            공간별로 저장 모델이 분리됩니다. 조직원은 해당 공간의 모든 모델을 볼
            수 있습니다. 사이트 접근 권한은 별도이며 이메일은 발송하지 않습니다.
          </p>
          <div className="row">
            <input
              placeholder="새 조직 이름"
              maxLength={60}
              value={name}
              onChange={(e) => set(e.target.value)}
            />
            <button disabled={!name.trim()} onClick={() => send({ name })}>
              조직 생성
            </button>
          </div>
          {t?.role === "admin" && (
            <>
              <h3>조직원 관리</h3>
              <input
                type="email"
                value={email}
                placeholder="로그인 이메일"
                onChange={(e) => addr(e.target.value.trim())}
              />
              <div className="row">
                <select value={role} onChange={(e) => pick(e.target.value)}>
                  <option value="viewer">조회 · 다운로드</option>
                  <option value="editor">조회 · 편집 · 저장</option>
                </select>
                <button
                  disabled={!email}
                  onClick={() => send({ id: current, email, role })}
                >
                  추가 · 변경
                </button>
              </div>
              {t.people.map((p) => (
                <div className="line" key={p.email}>
                  <small>
                    {p.email} · {p.role === "viewer" ? "조회" : "편집"}
                  </small>
                  <button
                    onClick={() =>
                      send({ id: current, email: p.email, role: "remove" })
                    }
                  >
                    권한 해제
                  </button>
                </div>
              ))}
            </>
          )}
          {error && <p>{error}</p>}
        </fieldset>
      </section>
    </div>
  );
}
