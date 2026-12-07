<script setup lang="ts">
import { computed, onMounted, onUnmounted, shallowRef } from "vue";
import { TAG_QUALITY_LABELS } from "@adui/scada-core";
import {
  createGatewayLabDocument,
  GatewayLabRuntime,
  GATEWAY_LAB_STATUS_LABELS,
  initialGatewayLabState,
  svgDataUrl,
} from "@adui/scada-runtime";

const project = createGatewayLabDocument();
const state = shallowRef(initialGatewayLabState);
const svg = computed(() => svgDataUrl(project, state.value.values));
const runtime = new GatewayLabRuntime((next) => {
  state.value = next;
});
onMounted(() => runtime.start());
onUnmounted(() => runtime.stop());
</script>

<template>
  <main
    id="scada-main-content"
    tabindex="-1"
    class="scada-shell scada-shell--overview"
    data-gateway-lab="true"
  >
    <header class="scada-header">
      <div>
        <p class="scada-eyebrow">ADui SCADA · 独立网关实验</p>
        <h1>独立网关模拟监控</h1>
      </div>
      <span class="scada-status" :data-status="state.status">
        {{ GATEWAY_LAB_STATUS_LABELS[state.status] }}
      </span>
    </header>
    <p class="scada-message" role="status">本机合成数据 · 机器身份未认证 · 不代表现场设备</p>
    <div class="scada-monitor-layout">
      <section class="scada-panel scada-process-panel" aria-label="独立网关模拟画面">
        <h2>模拟工艺流程</h2>
        <p class="scada-panel-subtitle">固定只读工程 · 不与用户工程绑定</p>
        <img class="scada-svg" :src="svg" alt="独立合成网关只读工艺画面" />
      </section>
      <div class="scada-monitor-side">
        <section class="scada-panel scada-values-panel" aria-label="网关 Tag 质量与采样时间">
          <h2>Tag 质量与采样时间</h2>
          <p class="scada-panel-subtitle">采样时间为平台接收 UTC，质量变化与心跳不计入采样。</p>
          <p v-if="state.values.length === 0">等待固定实验 Tag 快照</p>
          <div class="scada-tags">
            <div
              v-for="tag in state.values"
              :key="tag.tagId"
              class="flex flex-col gap-1"
              :data-tag-id="tag.tagId"
            >
              <div class="scada-tag">
                <strong>{{ tag.tagId }}</strong>
                <span>{{ tag.quality === "GOOD" ? String(tag.value ?? "--") : "--" }}</span>
                <small :data-quality="tag.quality">{{ TAG_QUALITY_LABELS[tag.quality] }}</small>
              </div>
              <time class="scada-panel-subtitle" :datetime="state.lastSampleAt[tag.tagId]">
                {{ state.lastSampleAt[tag.tagId] }}
              </time>
            </div>
          </div>
        </section>
      </div>
    </div>
    <footer>仅模拟数据 · 只读监控 · 不连接 PLC/DCS · 不记录正式历史或报警</footer>
  </main>
</template>
