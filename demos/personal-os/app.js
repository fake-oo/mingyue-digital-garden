(() => {
  "use strict";

  const STORAGE_KEY = "mingyue-personal-os-v1";
  const DAY_MS = 24 * 60 * 60 * 1000;

  const EVIDENCE = [
    { id: "focus", label: "深度推进", hint: "完成一次受保护的 90 分钟关键工作" },
    { id: "learn", label: "学习输出", hint: "完成一次回忆、应用或公开表达" },
    { id: "connect", label: "真实连接", hint: "主动倾听、感谢、澄清、求助或修复" },
    { id: "body", label: "照顾身体", hint: "睡眠、运动、饮食或恢复中至少做到一项" },
    { id: "courage", label: "勇气行动", hint: "做了一件重要但令自己不适的事" }
  ];

  const DOMAINS = [
    { id: "career", name: "职业与作品", note: "价值、成果、影响力" },
    { id: "capability", name: "能力与学习", note: "技能、判断、学习闭环" },
    { id: "relationship", name: "人际与连接", note: "信任、沟通、支持网络" },
    { id: "body", name: "身心与能量", note: "睡眠、运动、情绪、恢复" },
    { id: "character", name: "品格与自我信任", note: "诚实、勇气、承诺、修复" },
    { id: "resource", name: "资源与环境", note: "时间、金钱、工具、环境" }
  ];

  const BIND_FIELDS = ["identity", "oneThing", "energy", "friction", "ifThen", "good", "harm", "avoidance", "repair", "lesson", "tomorrow"];
  const WEEKLY_FIELDS = ["wins", "problem", "rootCause", "repair", "stop", "continue", "start", "nextOneThing", "calendar", "truth"];
  const AUDIT_FIELDS = ["success", "complaints", "avoidance", "promises", "identity", "oneProblem", "constraint", "pattern", "cost", "currentProblem"];
  const DIRECTION_FIELDS = ["identity3y", "outcome1y", "priority90d", "experiment", "lever", "leverWhy", "leverProof", "careerValue", "careerProof", "network"];
  const RESOURCE_IDS = ["time", "energy", "skill", "feedback", "support", "money"];

  const todayKey = dateKey(new Date());
  let activeDate = todayKey;
  let state = loadState();
  let toastTimer = null;

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  function dateKey(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function parseDateKey(key) {
    const [year, month, day] = key.split("-").map(Number);
    return new Date(year, month - 1, day, 12, 0, 0, 0);
  }

  function addDays(date, count) {
    const copy = new Date(date);
    copy.setDate(copy.getDate() + count);
    return copy;
  }

  function mondayOf(date) {
    const copy = new Date(date);
    const weekday = copy.getDay();
    const offset = weekday === 0 ? -6 : 1 - weekday;
    copy.setDate(copy.getDate() + offset);
    copy.setHours(12, 0, 0, 0);
    return copy;
  }

  function weekKeyOf(date) {
    return dateKey(mondayOf(date));
  }

  function createDay() {
    return {
      identity: "",
      oneThing: "",
      energy: 0,
      friction: "",
      ifThen: "",
      tasks: [
        { text: "", done: false },
        { text: "", done: false },
        { text: "", done: false }
      ],
      evidence: {
        focus: false,
        learn: false,
        connect: false,
        body: false,
        courage: false
      },
      good: "",
      harm: "",
      avoidance: "",
      repair: "",
      lesson: "",
      tomorrow: ""
    };
  }

  function createDefaultState() {
    const domains = {};
    DOMAINS.forEach((domain) => {
      domains[domain.id] = { current: 0, target: 0 };
    });

    return {
      version: 1,
      days: {},
      weeks: {},
      audit: createEmptyObject(AUDIT_FIELDS),
      resources: createEmptyObject(RESOURCE_IDS),
      direction: createEmptyObject(DIRECTION_FIELDS),
      domains
    };
  }

  function createEmptyObject(keys) {
    return keys.reduce((result, key) => {
      result[key] = "";
      return result;
    }, {});
  }

  function loadState() {
    const defaults = createDefaultState();
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (!saved || typeof saved !== "object") {
        return defaults;
      }

      return {
        ...defaults,
        ...saved,
        days: saved.days && typeof saved.days === "object" ? saved.days : {},
        weeks: saved.weeks && typeof saved.weeks === "object" ? saved.weeks : {},
        audit: { ...defaults.audit, ...(saved.audit || {}) },
        resources: { ...defaults.resources, ...(saved.resources || {}) },
        direction: { ...defaults.direction, ...(saved.direction || {}) },
        domains: mergeDomains(defaults.domains, saved.domains)
      };
    } catch (error) {
      console.warn("无法读取本地记录，已使用空白数据。", error);
      return defaults;
    }
  }

  function mergeDomains(defaults, saved) {
    const merged = {};
    DOMAINS.forEach(({ id }) => {
      merged[id] = {
        current: Number(saved?.[id]?.current) || 0,
        target: Number(saved?.[id]?.target) || 0
      };
    });
    return { ...defaults, ...merged };
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      showToast("浏览器未能保存记录，请先导出备份。");
      console.warn("无法写入本地记录。", error);
    }
  }

  function getDay(key = activeDate) {
    if (!state.days[key]) {
      state.days[key] = createDay();
    }
    const base = createDay();
    const day = state.days[key];

    BIND_FIELDS.forEach((field) => {
      if (typeof day[field] !== "string" && field !== "energy") {
        day[field] = base[field];
      }
    });
    if (typeof day.energy !== "number") {
      day.energy = 0;
    }
    if (!Array.isArray(day.tasks)) {
      day.tasks = base.tasks;
    }
    day.tasks = day.tasks.slice(0, 5).map((task) => ({
      text: typeof task?.text === "string" ? task.text : "",
      done: Boolean(task?.done)
    }));
    while (day.tasks.length < 3) {
      day.tasks.push({ text: "", done: false });
    }
    day.evidence = { ...base.evidence, ...(day.evidence || {}) };
    return day;
  }

  function getWeek(key = weekKeyOf(parseDateKey(activeDate))) {
    if (!state.weeks[key]) {
      state.weeks[key] = createEmptyObject(WEEKLY_FIELDS);
    }
    WEEKLY_FIELDS.forEach((field) => {
      if (typeof state.weeks[key][field] !== "string") {
        state.weeks[key][field] = "";
      }
    });
    return state.weeks[key];
  }

  function hasDayContent(day) {
    if (!day || typeof day !== "object") {
      return false;
    }
    const textFields = ["identity", "oneThing", "friction", "ifThen", "good", "harm", "avoidance", "repair", "lesson", "tomorrow"];
    if (textFields.some((field) => String(day[field] || "").trim())) {
      return true;
    }
    if (Number(day.energy) > 0) {
      return true;
    }
    if (Array.isArray(day.tasks) && day.tasks.some((task) => String(task?.text || "").trim() || task?.done)) {
      return true;
    }
    return Object.values(day.evidence || {}).some(Boolean);
  }

  function evidenceCount(day) {
    const evidence = Object.values(day.evidence || {}).filter(Boolean).length;
    const focusDone = Boolean(day.tasks?.[0]?.done);
    return Math.min(6, evidence + (focusDone ? 1 : 0));
  }

  function evidencePercent(day) {
    return Math.round((evidenceCount(day) / 6) * 100);
  }

  function formatLongDate(key) {
    const date = parseDateKey(key);
    const weekdays = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
    return `${date.getFullYear()} 年 ${date.getMonth() + 1} 月 ${date.getDate()} 日 · ${weekdays[date.getDay()]}`;
  }

  function formatShortDate(key) {
    const date = parseDateKey(key);
    return `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
  }

  function formatWeekRange(mondayKey) {
    const start = parseDateKey(mondayKey);
    const end = addDays(start, 6);
    const endLabel = start.getMonth() === end.getMonth()
      ? `${end.getDate()} 日`
      : `${end.getMonth() + 1} 月 ${end.getDate()} 日`;
    return `${start.getMonth() + 1} 月 ${start.getDate()} 日 – ${endLabel}`;
  }

  function renderIcons() {
    if (window.lucide && typeof window.lucide.createIcons === "function") {
      window.lucide.createIcons();
    }
  }

  function showToast(message) {
    const toast = document.getElementById("toast");
    if (!toast) {
      return;
    }
    window.clearTimeout(toastTimer);
    toast.textContent = message;
    toast.classList.add("is-visible");
    toastTimer = window.setTimeout(() => {
      toast.classList.remove("is-visible");
    }, 2400);
  }

  function setText(id, value) {
    const element = document.getElementById(id);
    if (element) {
      element.textContent = value;
    }
  }

  function renderDay() {
    const day = getDay();
    const isToday = activeDate === todayKey;

    setText("today-label", isToday ? "今天 · 每日运行" : formatLongDate(activeDate));
    setText("today-button", isToday ? `${formatShortDate(activeDate)}` : "回到今天");
    document.querySelectorAll("[data-bind]").forEach((field) => {
      const key = field.dataset.bind;
      if (key === "energy") {
        return;
      }
      field.value = day[key] || "";
    });

    document.querySelectorAll("[data-energy]").forEach((button) => {
      button.classList.toggle("is-active", Number(button.dataset.energy) === day.energy);
      button.setAttribute("aria-pressed", String(Number(button.dataset.energy) === day.energy));
    });

    renderTasks(day);
    renderEvidence(day);
    updateDaySummary(day);
  }

  function renderTasks(day) {
    const list = document.getElementById("task-list");
    if (!list) {
      return;
    }
    list.innerHTML = "";

    day.tasks.forEach((task, index) => {
      const row = document.createElement("div");
      row.className = `task-row${task.done ? " is-done" : ""}`;
      row.innerHTML = `
        <label class="round-check" title="标记完成">
          <input type="checkbox" data-task-check="${index}" ${task.done ? "checked" : ""} aria-label="任务 ${index + 1} 完成">
        </label>
        <input type="text" data-task-text="${index}" autocomplete="off" aria-label="任务 ${index + 1}" placeholder="${index === 0 ? "唯一关键结果：今天必须完成什么？" : "支持结果，或为重要事项让路"}">
        <button class="task-remove" type="button" data-task-remove="${index}" title="删除这一项" aria-label="删除任务 ${index + 1}">
          <i data-lucide="x"></i>
        </button>
      `;
      row.querySelector(`[data-task-text="${index}"]`).value = task.text;
      list.appendChild(row);
    });

    renderIcons();
  }

  function renderEvidence(day) {
    const list = document.getElementById("evidence-list");
    if (!list) {
      return;
    }
    list.innerHTML = EVIDENCE.map((item) => `
      <label class="evidence-item">
        <input type="checkbox" data-evidence="${item.id}" ${day.evidence[item.id] ? "checked" : ""}>
        <span>
          <strong>${item.label}</strong>
          <small>${item.hint}</small>
        </span>
      </label>
    `).join("");
  }

  function updateDaySummary(day = getDay()) {
    const count = evidenceCount(day);
    const percent = evidencePercent(day);
    const hasIdentity = String(day.identity || "").trim();
    const hasOneThing = String(day.oneThing || "").trim();
    const hasTasks = day.tasks.some((task) => String(task.text || "").trim());
    let dayState = "尚未定盘";
    let planStatus = "等待定盘";
    let planReady = false;

    if (hasIdentity && hasOneThing && hasTasks) {
      dayState = "已定盘，开始行动";
      planStatus = "定盘完成";
      planReady = true;
    } else if (hasIdentity || hasOneThing || hasTasks) {
      dayState = "正在定盘";
      planStatus = "继续写清";
    }

    if (count >= 5) {
      dayState = "证据充分，收束今天";
    } else if (count >= 3) {
      dayState = "关键行动已发生";
    }

    setText("day-state", dayState);
    setText("today-progress", `${count} / 6`);
    setText("plan-status", planStatus);
    document.getElementById("plan-status")?.classList.toggle("is-ready", planReady);
    setText("mirror-score", `${percent}%`);
    const bar = document.getElementById("mirror-score-bar");
    if (bar) {
      bar.style.width = `${percent}%`;
    }

    let copy = "先完成定盘，再看今天的证据。";
    if (count === 0 && hasDayContent(day)) {
      copy = "今天已经有记录。行动证据仍为空，先完成一个能留下事实的动作。";
    } else if (count > 0 && count < 3) {
      copy = "已经起步。现在只问：下一步最小但关键的动作是什么？";
    } else if (count >= 3 && count < 5) {
      copy = "关键行动已经发生。补上学习、连接或身体照顾，让一天更完整。";
    } else if (count >= 5) {
      copy = "今天的证据已经足够。把剩余精力用于收束、修复和明天第一动作。";
    }
    setText("mirror-score-copy", copy);
  }

  function renderWeekly() {
    const monday = mondayOf(parseDateKey(activeDate));
    setText("week-label", formatWeekRange(dateKey(monday)));
    const week = getWeek();

    document.querySelectorAll("[data-weekly]").forEach((field) => {
      field.value = week[field.dataset.weekly] || "";
    });

    renderWeeklyMetrics(monday);
    renderTrends();
  }

  function renderWeeklyMetrics(monday) {
    const weekDays = Array.from({ length: 7 }, (_, index) => {
      const key = dateKey(addDays(monday, index));
      return { key, day: state.days[key] };
    });
    const recorded = weekDays.filter(({ day }) => hasDayContent(day));
    const withFocus = weekDays.filter(({ day }) => String(day?.tasks?.[0]?.text || "").trim());
    const focusDone = withFocus.filter(({ day }) => Boolean(day.tasks[0]?.done));
    const courage = recorded.filter(({ day }) => Boolean(day.evidence?.courage)).length;
    const energies = recorded.map(({ day }) => Number(day?.energy || 0)).filter((value) => value > 0);
    const averageEnergy = energies.length
      ? (energies.reduce((sum, value) => sum + value, 0) / energies.length).toFixed(1)
      : "—";
    const focusRate = withFocus.length ? Math.round((focusDone.length / withFocus.length) * 100) : 0;

    setText("metric-days", String(recorded.length));
    setText("metric-focus-rate", `${focusRate}%`);
    setText("metric-courage", String(courage));
    setText("metric-energy", averageEnergy);
  }

  function renderTrends() {
    const list = document.getElementById("trend-list");
    if (!list) {
      return;
    }
    const end = parseDateKey(activeDate);
    const rows = [];
    let hasAny = false;

    for (let offset = 13; offset >= 0; offset -= 1) {
      const key = dateKey(addDays(end, -offset));
      const day = state.days[key];
      const hasContent = hasDayContent(day);
      hasAny = hasAny || hasContent;
      const percent = hasContent ? evidencePercent(day) : 0;
      rows.push(`
        <div class="trend-row${hasContent ? "" : " is-empty"}">
          <span class="trend-date">${formatShortDate(key)}</span>
          <div class="trend-track" title="${hasContent ? `行动证据 ${percent}%` : "尚未记录"}">
            <span style="width: ${percent}%"></span>
          </div>
          <div class="trend-dots" aria-label="行动证据">
            <i class="${day?.tasks?.[0]?.done ? "on focus" : "focus"}"></i>
            <i class="${day?.evidence?.learn ? "on learn" : "learn"}"></i>
            <i class="${day?.evidence?.connect ? "on connect" : "connect"}"></i>
            <i class="${day?.evidence?.courage ? "on courage" : "courage"}"></i>
          </div>
        </div>
      `);
    }

    list.innerHTML = hasAny
      ? rows.join("")
      : `${rows.join("")}<p class="trend-empty">开始记录后，这里会显示最近 14 天的行动证据。</p>`;
  }

  function renderBaseline() {
    const end = parseDateKey(activeDate);
    let recorded = 0;
    for (let offset = 13; offset >= 0; offset -= 1) {
      const key = dateKey(addDays(end, -offset));
      if (hasDayContent(state.days[key])) {
        recorded += 1;
      }
    }
    setText("baseline-progress", `${recorded} / 14`);
  }

  function renderAudit() {
    document.querySelectorAll("[data-audit]").forEach((field) => {
      field.value = state.audit[field.dataset.audit] || "";
    });
    document.querySelectorAll("[data-resource]").forEach((field) => {
      field.checked = Boolean(state.resources[field.dataset.resource]);
    });
  }

  function renderDirection() {
    document.querySelectorAll("[data-direction]").forEach((field) => {
      field.value = state.direction[field.dataset.direction] || "";
    });
    renderDomains();
  }

  function renderDomains() {
    const list = document.getElementById("domain-list");
    if (!list) {
      return;
    }
    list.innerHTML = DOMAINS.map((domain) => {
      const values = state.domains[domain.id] || { current: 0, target: 0 };
      const current = Number(values.current) || 0;
      const target = Number(values.target) || 0;
      return `
        <div class="domain-row" data-domain-row="${domain.id}">
          <div class="domain-name">
            <strong>${domain.name}</strong>
            <small>${domain.note}</small>
          </div>
          <div class="range-pair">
            <label>
              <span>今</span>
              <input type="range" min="0" max="10" step="1" value="${current}" data-domain="${domain.id}" data-kind="current" aria-label="${domain.name}当前分">
              <output>${current || "—"}</output>
            </label>
            <label>
              <span>标</span>
              <input type="range" min="0" max="10" step="1" value="${target}" data-domain="${domain.id}" data-kind="target" aria-label="${domain.name}目标分">
              <output>${target || "—"}</output>
            </label>
          </div>
          <div class="domain-gap">
            <strong>${current && target ? `+${Math.max(0, target - current)}` : "—"}</strong>
            <small>差距</small>
          </div>
        </div>
      `;
    }).join("");
  }

  function updateDomainRow(row) {
    if (!row) {
      return;
    }
    const id = row.dataset.domainRow;
    const values = state.domains[id];
    const outputs = row.querySelectorAll("output");
    outputs[0].textContent = values.current || "—";
    outputs[1].textContent = values.target || "—";
    row.querySelector(".domain-gap strong").textContent = values.current && values.target
      ? `+${Math.max(0, values.target - values.current)}`
      : "—";
  }

  function renderAll() {
    renderDay();
    renderWeekly();
    renderBaseline();
    renderAudit();
    renderDirection();
    renderIcons();
  }

  function showView(viewId, updateHash = true) {
    const validViews = ["today", "review", "baseline", "direction", "method"];
    const target = validViews.includes(viewId) ? viewId : "today";

    document.querySelectorAll("[data-view-panel]").forEach((panel) => {
      panel.classList.toggle("is-visible", panel.dataset.viewPanel === target);
    });
    document.querySelectorAll("[data-view]").forEach((button) => {
      const active = button.dataset.view === target;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", String(active));
    });
    if (updateHash) {
      history.replaceState(null, "", `#${target}`);
    }
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function switchDateBy(days) {
    activeDate = dateKey(addDays(parseDateKey(activeDate), days));
    renderDay();
    renderWeekly();
    renderBaseline();
  }

  function addTask() {
    const day = getDay();
    if (day.tasks.length >= 5) {
      showToast("一天最多保留 5 项，避免任务清单替代优先级。");
      return;
    }
    day.tasks.push({ text: "", done: false });
    saveState();
    renderTasks(day);
    updateDaySummary(day);
  }

  function removeTask(index) {
    const day = getDay();
    if (day.tasks.length <= 1) {
      showToast("至少保留一项。可以把它改写得更准确。");
      return;
    }
    day.tasks.splice(index, 1);
    saveState();
    renderTasks(day);
    updateDaySummary(day);
  }

  function copyReviewSummary() {
    const monday = mondayOf(parseDateKey(activeDate));
    const week = getWeek();
    const weekDays = Array.from({ length: 7 }, (_, index) => state.days[dateKey(addDays(monday, index))]);
    const recorded = weekDays.filter(hasDayContent);
    const withFocus = weekDays.filter((day) => String(day?.tasks?.[0]?.text || "").trim());
    const focusDone = withFocus.filter((day) => Boolean(day.tasks[0]?.done));
    const courage = recorded.filter((day) => Boolean(day.evidence?.courage)).length;
    const summary = [
      `【${formatWeekRange(dateKey(monday))} · 本周复盘】`,
      `记录天数：${recorded.length} / 7`,
      `关键结果：${focusDone.length} / ${withFocus.length}`,
      `勇气行动：${courage} 次`,
      "",
      `最有价值的结果：\n${week.wins || "未填写"}`,
      "",
      `反复问题：\n${week.problem || "未填写"}`,
      "",
      `真正根因：\n${week.rootCause || "未填写"}`,
      "",
      `停止：\n${week.stop || "未填写"}`,
      "",
      `继续：\n${week.continue || "未填写"}`,
      "",
      `开始：\n${week.start || "未填写"}`,
      "",
      `下周唯一关键结果：\n${week.nextOneThing || "未填写"}`,
      "",
      `已排入日历：\n${week.calendar || "未填写"}`,
      "",
      `对自己的诚实提醒：\n${week.truth || "未填写"}`
    ].join("\n");

    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(summary)
        .then(() => showToast("本周复盘已复制。"))
        .catch(() => fallbackCopy(summary));
    } else {
      fallbackCopy(summary);
    }
  }

  function fallbackCopy(text) {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.select();
    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch (error) {
      copied = false;
    }
    textarea.remove();
    showToast(copied ? "本周复盘已复制。" : "无法自动复制，请手动选择复盘内容。");
  }

  function exportData() {
    const payload = {
      exportedAt: new Date().toISOString(),
      system: "我心如明月 · 个人运行系统",
      data: state
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `我心如明月-备份-${todayKey}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    showToast("备份文件已导出。");
  }

  function resetData() {
    const confirmed = window.confirm("这会清空这台浏览器里的全部记录。建议先导出备份。确定继续吗？");
    if (!confirmed) {
      return;
    }
    localStorage.removeItem(STORAGE_KEY);
    state = createDefaultState();
    activeDate = todayKey;
    renderAll();
    showToast("记录已清空。");
  }

  function handleDocumentInput(event) {
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }

    if (target.matches("[data-bind]")) {
      const day = getDay();
      const key = target.dataset.bind;
      day[key] = target.value;
      saveState();
      updateDaySummary(day);
      renderBaseline();
      renderWeeklyMetrics(mondayOf(parseDateKey(activeDate)));
      return;
    }

    if (target.matches("[data-task-text]")) {
      const day = getDay();
      day.tasks[Number(target.dataset.taskText)].text = target.value;
      saveState();
      updateDaySummary(day);
      renderBaseline();
      renderWeeklyMetrics(mondayOf(parseDateKey(activeDate)));
      return;
    }

    if (target.matches("[data-weekly]")) {
      const week = getWeek();
      week[target.dataset.weekly] = target.value;
      saveState();
      return;
    }

    if (target.matches("[data-audit]")) {
      state.audit[target.dataset.audit] = target.value;
      saveState();
      return;
    }

    if (target.matches("[data-direction]")) {
      state.direction[target.dataset.direction] = target.value;
      saveState();
      return;
    }

    if (target.matches("[data-domain]")) {
      const id = target.dataset.domain;
      const kind = target.dataset.kind;
      state.domains[id][kind] = Number(target.value);
      saveState();
      updateDomainRow(target.closest("[data-domain-row]"));
    }
  }

  function handleDocumentChange(event) {
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }

    if (target.matches("[data-task-check]")) {
      const day = getDay();
      const index = Number(target.dataset.taskCheck);
      day.tasks[index].done = target.checked;
      saveState();
      renderTasks(day);
      updateDaySummary(day);
      renderWeeklyMetrics(mondayOf(parseDateKey(activeDate)));
      return;
    }

    if (target.matches("[data-evidence]")) {
      const day = getDay();
      day.evidence[target.dataset.evidence] = target.checked;
      saveState();
      updateDaySummary(day);
      renderBaseline();
      renderWeeklyMetrics(mondayOf(parseDateKey(activeDate)));
      return;
    }

    if (target.matches("[data-resource]")) {
      state.resources[target.dataset.resource] = target.checked;
      saveState();
    }
  }

  function handleDocumentClick(event) {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }

    const navButton = target.closest("[data-view]");
    if (navButton) {
      const view = navButton.dataset.view;
      if (view === "review") {
        renderWeekly();
      } else if (view === "baseline") {
        renderBaseline();
      } else if (view === "direction") {
        renderDirection();
      }
      showView(view);
      return;
    }

    const energyButton = target.closest("[data-energy]");
    if (energyButton) {
      const day = getDay();
      day.energy = Number(energyButton.dataset.energy);
      saveState();
      document.querySelectorAll("[data-energy]").forEach((button) => {
        const active = button === energyButton;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-pressed", String(active));
      });
      updateDaySummary(day);
      renderBaseline();
      renderWeeklyMetrics(mondayOf(parseDateKey(activeDate)));
      return;
    }

    const removeButton = target.closest("[data-task-remove]");
    if (removeButton) {
      removeTask(Number(removeButton.dataset.taskRemove));
      return;
    }

    if (target.closest("#add-task")) {
      addTask();
      return;
    }

    if (target.closest("#prev-day")) {
      switchDateBy(-1);
      return;
    }

    if (target.closest("#next-day")) {
      switchDateBy(1);
      return;
    }

    if (target.closest("#today-button")) {
      activeDate = todayKey;
      renderDay();
      renderWeekly();
      renderBaseline();
      return;
    }

    if (target.closest("#go-review")) {
      renderWeekly();
      showView("review");
      return;
    }

    if (target.closest("#copy-review")) {
      copyReviewSummary();
      return;
    }

    if (target.closest("#export-data")) {
      exportData();
      return;
    }

    if (target.closest("#reset-data")) {
      resetData();
    }
  }

  function init() {
    document.addEventListener("input", handleDocumentInput);
    document.addEventListener("change", handleDocumentChange);
    document.addEventListener("click", handleDocumentClick);

    const hash = window.location.hash.replace("#", "");
    showView(hash || "today", false);
    renderAll();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
