import { useEffect, useState } from "react";
import { TAG_QUALITY_LABELS } from "@adui/scada-core";
import {
  createGatewayLabDocument,
  GatewayLabRuntime,
  GATEWAY_LAB_STATUS_LABELS,
  initialGatewayLabState,
  svgDataUrl,
} from "@adui/scada-runtime";

const project = createGatewayLabDocument();

/** 仅在独立 gateway-lab 开发模式装配，不提供导入、编辑或发布入口。 */
export default function GatewayLabPage() {
  const [state, setState] = useState(initialGatewayLabState);
  useEffect(() => {
    const runtime = new GatewayLabRuntime(setState);
    runtime.start();
    return () => runtime.stop();
  }, []);
  return (
    <main
      id="scada-main-content"
      tabIndex={-1}
      className="scada-shell scada-shell--overview"
      data-gateway-lab="true"
    >
      <header className="scada-header">
        <div>
          <p className="scada-eyebrow">ADui SCADA · 独立网关实验</p>
          <h1>独立网关模拟监控</h1>
        </div>
        <span className="scada-status" data-status={state.status}>
          {GATEWAY_LAB_STATUS_LABELS[state.status]}
        </span>
      </header>
      <p className="scada-message" role="status">
        本机合成数据 · 机器身份未认证 · 不代表现场设备
      </p>
      <div className="scada-monitor-layout">
        <section className="scada-panel scada-process-panel" aria-label="独立网关模拟画面">
          <h2>模拟工艺流程</h2>
          <p className="scada-panel-subtitle">固定只读工程 · 不与用户工程绑定</p>
          <img
            className="scada-svg"
            src={svgDataUrl(project, state.values)}
            alt="独立合成网关只读工艺画面"
          />
        </section>
        <div className="scada-monitor-side">
          <section className="scada-panel scada-values-panel" aria-label="网关 Tag 质量与采样时间">
            <h2>Tag 质量与采样时间</h2>
            <p className="scada-panel-subtitle">
              采样时间为平台接收 UTC，质量变化与心跳不计入采样。
            </p>
            {state.values.length === 0 && <p>等待固定实验 Tag 快照</p>}
            <div className="scada-tags">
              {state.values.map((tag) => (
                <div key={tag.tagId} className="flex flex-col gap-1" data-tag-id={tag.tagId}>
                  <div className="scada-tag">
                    <strong>{tag.tagId}</strong>
                    <span>{tag.quality === "GOOD" ? String(tag.value ?? "--") : "--"}</span>
                    <small data-quality={tag.quality}>{TAG_QUALITY_LABELS[tag.quality]}</small>
                  </div>
                  <time className="scada-panel-subtitle" dateTime={state.lastSampleAt[tag.tagId]}>
                    {state.lastSampleAt[tag.tagId]}
                  </time>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
      <footer>仅模拟数据 · 只读监控 · 不连接 PLC/DCS · 不记录正式历史或报警</footer>
    </main>
  );
}
