(() => {
  'use strict';

  const AVATARS = ['PM', 'RD', 'QA', 'UX', 'OP', 'BD'];
  const PEER_PREFIX = 'guess-together-tw-';

  const QUICK_CHIPS = {
    twentyq: ['是吃的嗎？', '是活的嗎？', '比手機大嗎？', '跟台灣有關嗎？', '是人造的嗎？', '是甜的嗎？'],
    turtle: ['跟意外有關嗎？', '有第三人在場嗎？', '跟主角職業有關嗎？', '跟某個物品有關嗎？', '主角是人類嗎？'],
  };

  const VERDICT_META = {
    help: { label: '主持人說明', cls: 'verdict-partial' },
    yes: { label: '確認符合', cls: 'verdict-yes' },
    no: { label: '排除', cls: 'verdict-no' },
    partial: { label: '部分相關', cls: 'verdict-partial' },
    irrelevant: { label: '非關鍵', cls: 'verdict-irrelevant' },
    close: { label: '高度接近', cls: 'verdict-close' },
    solved: { label: '已結案', cls: 'verdict-solved' },
  };

  const $ = (id) => document.getElementById(id);

  const screens = {
    lobby: $('screen-lobby'),
    waiting: $('screen-waiting'),
    game: $('screen-game'),
    result: $('screen-result'),
  };

  const els = {
    aiUsagePill: $('ai-usage-pill'),
    aiUsageText: $('ai-usage-text'),
    openAiModalBtn: $('open-ai-modal-btn'),
    aiModalOverlay: $('ai-modal-overlay'),
    modalAiCloseBtn: $('modal-ai-close-btn'),
    modalAiSaveBtn: $('modal-ai-save-btn'),
    modalAiProvider: $('modal-ai-provider'),
    modalAiModelWrap: $('modal-ai-model-wrap'),
    modalAiModel: $('modal-ai-model'),
    modalAiKeyWrap: $('modal-ai-key-wrap'),
    modalAiKey: $('modal-ai-key'),
    modalTestAiBtn: $('modal-test-ai-btn'),
    inviteModalOverlay: $('invite-modal-overlay'),
    inviteRoomCode: $('invite-room-code'),
    inviteNicknameInput: $('invite-nickname-input'),
    inviteCancelBtn: $('invite-cancel-btn'),
    inviteJoinBtn: $('invite-join-btn'),
    connPill: $('conn-pill'),
    connText: $('conn-text'),
    muteBtn: $('mute-btn'),
    sheetsUserAvatar: $('sheets-user-avatar'),
    avatarPicker: $('avatar-picker'),
    nicknameInput: $('nickname-input'),
    createRoomBtn: $('create-room-btn'),
    joinRoomBtn: $('join-room-btn'),
    roomCodeInput: $('room-code-input'),
    lobbyError: $('lobby-error'),

    displayRoomCode: $('display-room-code'),
    copyCodeBtn: $('copy-code-btn'),
    copyLinkBtn: $('copy-link-btn'),
    playersList: $('players-list'),
    waitingHint: $('waiting-hint'),
    leaveRoomBtn: $('leave-room-btn'),
    startGameBtn: $('start-game-btn'),
    settingsLockNote: $('settings-lock-note'),
    gametypeSelect: $('gametype-select'),
    gametypeDesc: $('gametype-desc'),
    categoryWrap: $('category-wrap'),
    categorySelect: $('category-select'),
    turtleSourceWrap: $('turtle-source-wrap'),
    turtleSourceSelect: $('turtle-source-select'),
    scoreModeSelect: $('score-mode-select'),
    roundsSelect: $('rounds-select'),
    timeSelect: $('time-select'),

    aiConfigBox: $('ai-config-box'),
    aiProviderSelect: $('ai-provider-select'),
    aiModelWrap: $('ai-model-wrap'),
    aiModelSelect: $('ai-model-select'),
    aiKeyWrap: $('ai-key-wrap'),
    aiKeyInput: $('ai-key-input'),
    testAiBtn: $('test-ai-btn'),
    guestAiBadge: $('guest-ai-badge'),

    hudPlayers: $('hud-players'),
    roundPill: $('round-pill'),
    timerText: $('timer-text'),
    timerBarFill: $('timer-bar-fill'),
    hudModeBadge: $('hud-mode-badge'),
    endGameBtn: $('end-game-btn'),
    exitGameBtn: $('exit-game-btn'),
    qCategory: $('q-category'),
    qMeta: $('q-meta'),
    qTitle: $('q-title'),
    qPrompt: $('q-prompt'),
    heatLabel: $('heat-label'),
    heatStatus: $('heat-status'),
    heatBarFill: $('heat-bar-fill'),
    hintChips: [$('hint-0')],
    roundOverlay: $('round-overlay'),
    roundResultEmoji: $('round-result-emoji'),
    roundResultTitle: $('round-result-title'),
    roundAnswerText: $('round-answer-text'),
    roundTruthDetail: $('round-truth-detail'),
    roundNextCountdown: $('round-next-countdown'),
    nextRoundNowBtn: $('next-round-now-btn'),
    requestHintBtn: $('request-hint-btn'),
    skipRoundBtn: $('skip-round-btn'),

    aiModeTag: $('ai-mode-tag'),
    chatFeed: $('chat-feed'),
    aiTyping: $('ai-typing'),
    quickChips: $('quick-chips'),
    guessForm: $('guess-form'),
    guessInput: $('guess-input'),

    finalTrophy: $('final-trophy'),
    finalHeadline: $('final-headline'),
    finalSub: $('final-sub'),
    finalScoreboard: $('final-scoreboard'),
    finalStats: $('final-stats'),
    playAgainBtn: $('play-again-btn'),
    backLobbyBtn: $('back-lobby-btn'),
    toast: $('toast'),
    confettiCanvas: $('confetti-canvas'),
  };

  // ===== Local Client State =====
  let peer = null;
  let hostConn = null;
  let guestConns = new Map();
  let isHost = false;
  let myId = '';
  let myAvatar = AVATARS[0];
  let myName = '';
  let roomCode = '';
  let muted = true; // Office stealth default: muted
  let audioCtx = null;

  // Host-only local AI config (NEVER synced to guests)
  let savedModel = localStorage.getItem('gt_ai_model') || 'gemini-3.5-flash-lite';
  if (savedModel === 'gemini-2.5-flash-lite' || savedModel === 'gemini-2.5-flash') {
    savedModel = 'gemini-3.5-flash-lite';
    localStorage.setItem('gt_ai_model', savedModel);
  }
  let aiKeysByProvider = {};
  try {
    aiKeysByProvider = JSON.parse(localStorage.getItem('gt_ai_keys') || '{}') || {};
  } catch (_) {
    aiKeysByProvider = {};
  }
  const initialProvider = localStorage.getItem('gt_ai_provider') || 'gemini';
  const legacyKey = localStorage.getItem('gt_ai_key') || '';
  if (legacyKey && initialProvider !== 'offline' && !aiKeysByProvider[initialProvider]) {
    aiKeysByProvider[initialProvider] = legacyKey;
    localStorage.setItem('gt_ai_keys', JSON.stringify(aiKeysByProvider));
  }
  function getSavedKeyFor(provider) {
    return (provider && provider !== 'offline' && aiKeysByProvider[provider]) ? aiKeysByProvider[provider] : '';
  }
  function saveKeyFor(provider, key) {
    if (!provider || provider === 'offline') return;
    aiKeysByProvider[provider] = key;
    localStorage.setItem('gt_ai_keys', JSON.stringify(aiKeysByProvider));
    localStorage.setItem('gt_ai_key', key);
  }

  let aiConfig = {
    provider: initialProvider,
    model: savedModel,
    apiKey: getSavedKeyFor(initialProvider),
  };

  // Batch queue for frugal AI calls (Host only)
  let pendingBatch = [];
  let batchTimer = null;

  // Authoritative game state (synced to guests; contains NO apiKey)
  let state = createInitialState();
  let timerInterval = null;
  let lastRenderedRound = -1;
  let lastOverlayShown = false;

  function createInitialState() {
    return {
      phase: 'lobby',
      settings: {
        gameType: 'twentyq',
        mode: 'versus',
        category: 'all',
        turtleSource: 'bank',
        rounds: 5,
        timePerRound: 120,
      },
      aiHostLabel: '離線智慧主持人',
      aiThinking: false,
      aiCallCount: 0,
      players: [],
      deck: [],
      roundIndex: 0,
      timeLeft: 120,
      heat: 10,
      askCount: 0,
      unlockedHints: 0,
      roundWinner: null,
      roundTimedOut: false,
      roundSkipped: false,
      nextRoundIn: 5,
      skipVotes: [],
      messages: [],
      stats: {
        totalCorrect: 0,
        totalGuesses: 0,
        fastestSeconds: null,
      },
    };
  }

  // ===== Initialization =====
  function init() {
    renderAvatarPicker();
    restoreProfile();
    restoreAiConfigUI();
    initLastPlayedTooltip();
    checkUrlRoom();
    bindEvents();
    setConnectionStatus('idle', '尚未連線');
  }

  function formatRelativePlayTime(ts) {
    if (!ts) return '上次編輯時間：尚未紀錄';
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 60) return '上次編輯時間：剛剛';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `上次編輯時間：${diffMin} 分鐘前`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `上次編輯時間：${diffHr} 小時前`;
    const diffDay = Math.floor(diffHr / 24);
    return `上次編輯時間：${diffDay} 天前`;
  }

  function updateLastPlayedTooltip() {
    const el = $('sheets-history-btn');
    if (!el) return;
    const ts = Number(localStorage.getItem('gt_last_played_at') || 0);
    el.setAttribute('data-tooltip', formatRelativePlayTime(ts));
  }

  function recordLastPlayedNow() {
    localStorage.setItem('gt_last_played_at', String(Date.now()));
    updateLastPlayedTooltip();
  }

  function initLastPlayedTooltip() {
    updateLastPlayedTooltip();
    setInterval(updateLastPlayedTooltip, 30000);
    const titleEl = $('sheets-doc-title');
    if (titleEl) {
      const savedTitle = localStorage.getItem('gt_doc_title');
      if (savedTitle) {
        titleEl.textContent = savedTitle;
        document.title = `${savedTitle} - Google 試算表`;
      }
      const commitTitle = () => {
        const clean = titleEl.textContent.replace(/\s+/g, ' ').trim() || '物料追蹤進度';
        titleEl.textContent = clean;
        document.title = `${clean} - Google 試算表`;
        localStorage.setItem('gt_doc_title', clean);
      };
      titleEl.addEventListener('blur', commitTitle);
      titleEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          titleEl.blur();
        }
      });
    }
  }

  function renderAvatarPicker() {
    els.avatarPicker.innerHTML = '';
    AVATARS.forEach((emoji, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'avatar-opt' + (idx === 0 ? ' selected' : '');
      btn.textContent = emoji;
      btn.setAttribute('aria-label', `頭像 ${emoji}`);
      btn.addEventListener('click', () => {
        myAvatar = emoji;
        localStorage.setItem('gt_avatar', emoji);
        document.querySelectorAll('.avatar-opt').forEach((b) => b.classList.remove('selected'));
        btn.classList.add('selected');
      });
      els.avatarPicker.appendChild(btn);
    });
  }

  function updateSheetsAvatar(nameStr) {
    if (!els.sheetsUserAvatar) return;
    const raw = (nameStr !== undefined ? nameStr : els.nicknameInput.value || '').trim();
    const firstChar = raw ? Array.from(raw)[0].toUpperCase() : 'V';
    els.sheetsUserAvatar.textContent = firstChar;
    els.sheetsUserAvatar.title = raw ? `目前成員：${raw}` : '目前成員';
  }

  function restoreProfile() {
    const savedName = localStorage.getItem('gt_name');
    const savedAvatar = localStorage.getItem('gt_avatar');
    if (savedName) els.nicknameInput.value = savedName;
    updateSheetsAvatar(savedName || '');
    els.nicknameInput.addEventListener('input', () => {
      updateSheetsAvatar(els.nicknameInput.value);
    });
    if (savedAvatar && AVATARS.includes(savedAvatar)) {
      myAvatar = savedAvatar;
      document.querySelectorAll('.avatar-opt').forEach((b) => {
        b.classList.toggle('selected', b.textContent === savedAvatar);
      });
    }
  }

  function restoreAiConfigUI() {
    els.aiProviderSelect.value = aiConfig.provider;
    els.aiKeyInput.value = aiConfig.apiKey;
    updateModelOptions();
    els.aiModelSelect.value = aiConfig.model;
    updateAiHostLabel();
  }

  let groqLiveModels = [];
  let chatanywhereLiveModels = [];

  const OPENAI_COMPAT_ENDPOINTS = {
    groq: 'https://api.groq.com/openai/v1/chat/completions',
    chatanywhere: 'https://api.chatanywhere.org/v1/chat/completions',
  };

  function hasAiConnection() {
    return aiConfig.provider === 'ollama' ||
      (aiConfig.provider !== 'offline' && aiConfig.apiKey.trim().length > 5);
  }

  async function callLocalAi(systemPrompt, userPrompt, numPredict, formatOverride = null) {
    let res;
    try {
      res = await fetch('http://127.0.0.1:11434/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(180000),
        body: JSON.stringify({
          model: aiConfig.model,
          stream: false,
          think: false,
          format: formatOverride || (numPredict > 500 ? 'json' : {
            type: 'object',
            properties: {
              check: { type: 'string', maxLength: 60 },
              verdict: { type: 'string', enum: ['yes', 'no', 'partial', 'irrelevant', 'close', 'solved'] },
              hint: { type: 'string', enum: ['', '還差事件動機', '還差人物身分', '還差人物關係', '還差物品用途', '還差事件順序', '還差發生方式', '還差現場環境', '還差關鍵因果'] },
            },
            required: ['check', 'verdict', 'hint'],
            additionalProperties: false,
          }),
          keep_alive: '30m',
          options: { temperature: numPredict > 500 ? 0.8 : 0, num_predict: numPredict, num_ctx: numPredict > 500 ? 4096 : 2048, ...(formatOverride ? { presence_penalty: 0, repeat_penalty: 1 } : {}) },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      });
    } catch (err) {
      throw new Error(err.name === 'TimeoutError'
        ? '本地 AI 回應逾時，請稍後再試。'
        : '無法連線本地 AI。請先執行「啟動本地AI.cmd」；若瀏覽器詢問本機網路存取權限，請允許。');
    }
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '本地 AI HTTP ' + res.status);
    if (!data.message?.content) throw new Error('本地 AI 未傳回文字');
    return data.message.content;
  }

  async function fetchProviderModels(provider, apiKey) {
    if (provider === 'groq') {
      if (!apiKey || !apiKey.trim()) return [];
      try {
        const res = await fetch('https://api.groq.com/openai/v1/models', {
          headers: { Authorization: `Bearer ${apiKey.trim()}` },
        });
        if (!res.ok) return [];
        const data = await res.json();
        const skipRe = /whisper|tts|guard|embed|moderation|audio|playai|orpheus|allam/i;
        const priority = ['qwen/qwen3.8-27b', 'qwen/qwen3-32b', 'openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'openai/gpt-oss-20b'];
        const list = (data.data || [])
          .map((m) => m.id)
          .filter((id) => id && !skipRe.test(id))
          .sort((a, b) => {
            const pa = priority.indexOf(a);
            const pb = priority.indexOf(b);
            if (pa !== -1 || pb !== -1) return (pa === -1 ? 999 : pa) - (pb === -1 ? 999 : pb);
            return a.localeCompare(b);
          });
        if (list.length > 0) {
          groqLiveModels = list;
          syncFetchedModel(provider, list);
        }
        return list;
      } catch (_) {
        return [];
      }
    } else if (provider === 'chatanywhere') {
      if (!apiKey || !apiKey.trim()) return [];
      try {
        const res = await fetch('https://api.chatanywhere.org/v1/models', {
          headers: { Authorization: `Bearer ${apiKey.trim()}` },
        });
        if (!res.ok) return [];
        const data = await res.json();
        const priority = ['gpt-4o-mini', 'gpt-3.5-turbo', 'gpt-4o', 'deepseek-chat'];
        const allowRe = /gpt-4o-mini|gpt-3\.5-turbo|gpt-4o|deepseek/i;
        const list = (data.data || [])
          .map((m) => m.id)
          .filter((id) => id && allowRe.test(id))
          .sort((a, b) => {
            const pa = priority.indexOf(a);
            const pb = priority.indexOf(b);
            if (pa !== -1 || pb !== -1) return (pa === -1 ? 999 : pa) - (pb === -1 ? 999 : pb);
            return a.localeCompare(b);
          });
        if (list.length > 0) {
          chatanywhereLiveModels = list;
          syncFetchedModel(provider, list);
        }
        return list;
      } catch (_) {
        return [];
      }
    }
    return [];
  }

  function syncFetchedModel(provider, list) {
    if (aiConfig.provider === provider && !list.includes(aiConfig.model)) {
      aiConfig.model = list[0];
      localStorage.setItem('gt_ai_model', aiConfig.model);
    }
    updateModelOptions();
    if (els.modalAiModel && els.modalAiProvider && els.modalAiProvider.value === provider) {
      updateModelOptionsFor(provider, els.modalAiModel, els.modalAiModelWrap, els.modalAiKeyWrap);
    }
  }

  function updateModelOptionsFor(provider, modelSelectEl, modelWrapEl, keyWrapEl) {
    modelWrapEl.classList.toggle('hidden', provider === 'offline');
    keyWrapEl.classList.toggle('hidden', provider === 'offline');
    keyWrapEl.querySelectorAll('label, input, details').forEach((el) => {
      el.classList.toggle('hidden', provider === 'ollama');
    });
    let localNote = keyWrapEl.querySelector('.local-ai-note');
    if (!localNote) {
      localNote = document.createElement('p');
      localNote.className = 'local-ai-note muted small';
      localNote.textContent = '免 API Key。請在這台房主電腦啟動本地 AI，並允許瀏覽器存取本機網路。朋友不需安裝。';
      keyWrapEl.prepend(localNote);
    }
    localNote.classList.toggle('hidden', provider !== 'ollama');

    if (provider === 'ollama') {
      const localModels = ['qwen3.5:4b', 'qwen3:8b'];
      modelSelectEl.innerHTML = '<option value="qwen3.5:4b">Qwen3.5 4B</option><option value="qwen3:8b">Qwen3 8B</option>';
      if (localStorage.getItem('gt_local_model_version') !== 'qwen35' || !localModels.includes(aiConfig.model)) {
        aiConfig.model = 'qwen3.5:4b';
        localStorage.setItem('gt_ai_model', aiConfig.model);
      }
      localStorage.setItem('gt_local_model_version', 'qwen35');
    } else if (provider === 'gemini') {
      modelSelectEl.innerHTML = `
        <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite（最新最省）</option>
        <option value="gemini-3.5-flash">gemini-3.5-flash（更聰明）</option>
      `;
      if (!aiConfig.model.startsWith('gemini-3.5')) aiConfig.model = 'gemini-3.5-flash-lite';
    } else if (provider === 'groq') {
      const list = groqLiveModels.length > 0
        ? groqLiveModels
        : ['qwen/qwen3.8-27b', 'qwen/qwen3-32b', 'openai/gpt-oss-120b'];
      modelSelectEl.innerHTML = list
        .map((id) => `<option value="${escapeHtml(id)}">${escapeHtml(id)}</option>`)
        .join('');
      if (!list.includes(aiConfig.model)) aiConfig.model = list[0];
    } else if (provider === 'chatanywhere') {
      const list = chatanywhereLiveModels.length > 0
        ? chatanywhereLiveModels
        : ['gpt-4o-mini', 'gpt-3.5-turbo', 'gpt-4o', 'deepseek-chat'];
      modelSelectEl.innerHTML = list
        .map((id) => `<option value="${escapeHtml(id)}">${escapeHtml(id)}</option>`)
        .join('');
      if (!list.includes(aiConfig.model)) aiConfig.model = list[0];
    }
    modelSelectEl.value = aiConfig.model;
  }

  function updateModelOptions() {
    updateModelOptionsFor(aiConfig.provider, els.aiModelSelect, els.aiModelWrap, els.aiKeyWrap);
  }

  function syncAiModalFromConfig() {
    if (!els.modalAiProvider) return;
    els.modalAiProvider.value = aiConfig.provider;
    els.modalAiKey.value = aiConfig.apiKey;
    updateModelOptionsFor(aiConfig.provider, els.modalAiModel, els.modalAiModelWrap, els.modalAiKeyWrap);
  }

  function openAiModal() {
    if (!isHost || !els.aiModalOverlay) return;
    syncAiModalFromConfig();
    els.aiModalOverlay.classList.remove('hidden');
  }

  function closeAiModal() {
    if (!els.aiModalOverlay) return;
    els.aiModalOverlay.classList.add('hidden');
  }

  function updateAiHostLabel() {
    if (aiConfig.provider === 'ollama') {
      state.aiHostLabel = '本地 AI (' + aiConfig.model + ')';
    } else if (aiConfig.provider === 'offline' || !aiConfig.apiKey.trim()) {
      state.aiHostLabel = '離線規則引擎（0 用量）';
    } else if (aiConfig.provider === 'gemini') {
      state.aiHostLabel = `Copilot (${aiConfig.model})`;
    } else {
      state.aiHostLabel = `Copilot (${aiConfig.model})`;
    }
  }

  function checkUrlRoom() {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    if (code) {
      const cleanCode = code.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10);
      els.roomCodeInput.value = cleanCode;
      if (cleanCode && els.inviteModalOverlay) {
        if (els.inviteRoomCode) els.inviteRoomCode.textContent = cleanCode;
        if (els.inviteNicknameInput) {
          els.inviteNicknameInput.value = els.nicknameInput.value || '';
        }
        els.inviteModalOverlay.classList.remove('hidden');
        setTimeout(() => {
          if (els.inviteNicknameInput) {
            els.inviteNicknameInput.focus();
            els.inviteNicknameInput.select();
          }
        }, 50);
      }
    }
  }

  function bindEvents() {
    const bossOverlay = $('boss-overlay');
    const sheetsWorkspace = document.querySelector('.sheets-workspace');
    if (bossOverlay && sheetsWorkspace) {
      sheetsWorkspace.appendChild(bossOverlay);
    }
    // Fix row numbers (Row 1 = header, Row 2..146 = data) & enable Excel-like cell selection/editing (non-persistent)
    const bossTable = bossOverlay ? bossOverlay.querySelector('.boss-table') : null;
    let repaintBossRange = () => {};
    if (bossTable) {
      bossTable.querySelectorAll('tbody tr').forEach((tr, idx) => {
        const rn = tr.querySelector('.row-num');
        if (rn) rn.textContent = String(idx + 2);
      });
      const colLetters = ['', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
      let selectedBossCell = null;
      const selectBossCell = (cell) => {
        if (!cell || cell.classList.contains('row-num')) return;
        if (selectedBossCell && selectedBossCell !== cell) {
          selectedBossCell.classList.remove('boss-cell-selected');
          selectedBossCell.removeAttribute('contenteditable');
        }
        selectedBossCell = cell;
        cell.classList.add('boss-cell-selected');
        const tr = cell.parentElement;
        const rowNumEl = tr ? tr.querySelector('.row-num') : null;
        const rowNum = rowNumEl ? rowNumEl.textContent : '1';
        const colIdx = cell.cellIndex;
        const fCell = $('formula-cell-ref');
        const fContent = $('formula-content');
        if (fCell) fCell.textContent = `${colLetters[colIdx] || 'A'}${rowNum}`;
        if (fContent) fContent.textContent = cell.textContent;
      };
      // ===== Drag range selection + fill handle dot =====
      const bossBody = bossOverlay.querySelector('.boss-body');
      const gridRows = [bossTable.querySelector('thead tr.boss-header-row'), ...bossTable.querySelectorAll('tbody tr')];
      const rangeBox = document.createElement('div');
      rangeBox.className = 'boss-range-box hidden';
      rangeBox.innerHTML = '<span class="boss-fill-handle"></span>';
      bossBody.appendChild(rangeBox);
      let rangeAnchor = null;
      let rangeFocus = null;
      let rangeDragging = false;
      const cellAt = (r, c) => (gridRows[r] ? gridRows[r].children[c] : null);
      const posOf = (cell) => ({ r: gridRows.indexOf(cell.parentElement), c: cell.cellIndex });
      const paintRange = () => {
        bossTable.querySelectorAll('.boss-in-range').forEach((el) => el.classList.remove('boss-in-range'));
        if (!rangeAnchor || !rangeFocus || bossOverlay.classList.contains('hidden')) return;
        const r1 = Math.min(rangeAnchor.r, rangeFocus.r);
        const r2 = Math.max(rangeAnchor.r, rangeFocus.r);
        const c1 = Math.min(rangeAnchor.c, rangeFocus.c);
        const c2 = Math.max(rangeAnchor.c, rangeFocus.c);
        const multi = r1 !== r2 || c1 !== c2;
        if (multi) {
          for (let r = r1; r <= r2; r++) {
            for (let c = c1; c <= c2; c++) {
              const cell = cellAt(r, c);
              if (cell) cell.classList.add('boss-in-range');
            }
          }
        }
        const tl = cellAt(r1, c1);
        const br = cellAt(r2, c2);
        if (!tl || !br) return;
        const bodyRect = bossBody.getBoundingClientRect();
        const a = tl.getBoundingClientRect();
        const b = br.getBoundingClientRect();
        rangeBox.style.left = `${a.left - bodyRect.left + bossBody.scrollLeft}px`;
        rangeBox.style.top = `${a.top - bodyRect.top + bossBody.scrollTop}px`;
        rangeBox.style.width = `${b.right - a.left}px`;
        rangeBox.style.height = `${b.bottom - a.top}px`;
        rangeBox.classList.toggle('is-multi', multi);
        rangeBox.classList.remove('hidden');
        const fCell = $('formula-cell-ref');
        if (fCell) {
          fCell.textContent = multi
            ? `${colLetters[c1]}${r1 + 1}:${colLetters[c2]}${r2 + 1}`
            : `${colLetters[c1]}${r1 + 1}`;
        }
      };
      repaintBossRange = paintRange;
      const setSingleRange = (cell) => {
        rangeAnchor = posOf(cell);
        rangeFocus = posOf(cell);
        paintRange();
      };

      const firstHeaderCell = bossTable.querySelector('thead tr.boss-header-row th:nth-child(2)');
      if (firstHeaderCell) {
        selectBossCell(firstHeaderCell);
        rangeAnchor = posOf(firstHeaderCell);
        rangeFocus = posOf(firstHeaderCell);
      }

      bossTable.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        const cell = e.target.closest('td, thead tr.boss-header-row th');
        if (!cell || cell.classList.contains('row-num')) return;
        if (cell.isContentEditable) return;
        e.preventDefault();
        if (e.shiftKey && rangeAnchor) {
          rangeFocus = posOf(cell);
        } else {
          selectBossCell(cell);
          rangeAnchor = posOf(cell);
          rangeFocus = posOf(cell);
        }
        rangeDragging = true;
        paintRange();
      });
      document.addEventListener('mousemove', (e) => {
        if (!rangeDragging) return;
        const bodyRect = bossBody.getBoundingClientRect();
        if (e.clientY > bodyRect.bottom - 24) bossBody.scrollTop += 18;
        else if (e.clientY < bodyRect.top + 50) bossBody.scrollTop -= 18;
        if (e.clientX > bodyRect.right - 24) bossBody.scrollLeft += 18;
        else if (e.clientX < bodyRect.left + 50) bossBody.scrollLeft -= 18;
        const el = document.elementFromPoint(e.clientX, e.clientY);
        const cell = el && el.closest ? el.closest('.boss-table td, .boss-table thead tr.boss-header-row th') : null;
        if (!cell || cell.classList.contains('row-num')) return;
        const p = posOf(cell);
        if (p.r < 0) return;
        if (!rangeFocus || p.r !== rangeFocus.r || p.c !== rangeFocus.c) {
          rangeFocus = p;
          paintRange();
        }
      });
      document.addEventListener('mouseup', () => {
        rangeDragging = false;
      });
      window.addEventListener('resize', paintRange);
      bossTable.addEventListener('dblclick', (e) => {
        const cell = e.target.closest('td, thead tr.boss-header-row th');
        if (!cell || cell.classList.contains('row-num')) return;
        selectBossCell(cell);
        cell.setAttribute('contenteditable', 'true');
        cell.focus();
      });
      bossTable.addEventListener('input', (e) => {
        const cell = e.target.closest('td, thead tr.boss-header-row th');
        if (cell && cell === selectedBossCell) {
          const fContent = $('formula-content');
          if (fContent) fContent.textContent = cell.textContent;
        }
      });
      bossTable.addEventListener('keydown', (e) => {
        if (!selectedBossCell) return;
        if (e.key === 'Enter' && selectedBossCell.isContentEditable) {
          e.preventDefault();
          selectedBossCell.removeAttribute('contenteditable');
          selectedBossCell.blur();
          const tr = selectedBossCell.parentElement;
          const nextTr = tr && tr.nextElementSibling;
          if (nextTr && nextTr.children[selectedBossCell.cellIndex]) {
            const nextCell = nextTr.children[selectedBossCell.cellIndex];
            selectBossCell(nextCell);
            setSingleRange(nextCell);
          }
        }
      });
    }
    const tabMain = $('tab-main-sheet');
    const tabKpi = $('tab-kpi-sheet');
    const setBossVisible = (show) => {
      if (!bossOverlay) return;
      bossOverlay.classList.toggle('hidden', !show);
      if (tabMain) tabMain.classList.toggle('active', !show);
      if (tabKpi) tabKpi.classList.toggle('active', show);
      if (show) requestAnimationFrame(() => repaintBossRange());
    };
    const toggleBoss = () => bossOverlay && setBossVisible(bossOverlay.classList.contains('hidden'));
    if ($('boss-btn')) $('boss-btn').addEventListener('click', toggleBoss);
    if ($('boss-close-btn')) $('boss-close-btn').addEventListener('click', () => setBossVisible(false));
    if ($('menu-boss-btn')) $('menu-boss-btn').addEventListener('click', toggleBoss);
    if (tabKpi) tabKpi.addEventListener('click', () => setBossVisible(true));
    if (tabMain) tabMain.addEventListener('click', () => setBossVisible(false));
    if ($('menu-api-btn')) {
      $('menu-api-btn').addEventListener('click', () => {
        if (isHost && state.phase !== 'lobby' && state.phase !== 'waiting') openAiModal();
        else showToast('建立房間並開始後，可在此即時更換 API 設定');
      });
    }
    if ($('menu-help-btn')) {
      $('menu-help-btn').addEventListener('click', copyPlayedQuestionsReport);
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const active = document.activeElement;
        if (active && active.isContentEditable && active.closest && active.closest('.boss-table')) {
          active.removeAttribute('contenteditable');
          active.blur();
          return;
        }
        toggleBoss();
      }
    });

    els.muteBtn.addEventListener('click', () => {
      muted = !muted;
      els.muteBtn.textContent = muted ? '靜音' : '音效開';
      showToast(muted ? '已切換為靜音' : '提示音效已開啟');
    });

    els.createRoomBtn.addEventListener('click', handleCreateRoom);
    els.joinRoomBtn.addEventListener('click', handleJoinRoom);
    els.roomCodeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleJoinRoom();
    });

    // Invite link quick-join modal
    const submitInviteJoin = () => {
      if (els.inviteNicknameInput) {
        const nameVal = els.inviteNicknameInput.value.trim();
        if (nameVal) {
          els.nicknameInput.value = nameVal;
          updateSheetsAvatar(nameVal);
        }
      }
      if (els.inviteModalOverlay) els.inviteModalOverlay.classList.add('hidden');
      handleJoinRoom();
    };
    if (els.inviteJoinBtn) els.inviteJoinBtn.addEventListener('click', submitInviteJoin);
    if (els.inviteNicknameInput) {
      els.inviteNicknameInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') submitInviteJoin();
      });
    }
    if (els.inviteCancelBtn) {
      els.inviteCancelBtn.addEventListener('click', () => {
        if (els.inviteModalOverlay) els.inviteModalOverlay.classList.add('hidden');
      });
    }

    els.copyCodeBtn.addEventListener('click', () => copyText(roomCode, '已複製房間代碼！'));
    els.copyLinkBtn.addEventListener('click', () => {
      const url = new URL(window.location.href);
      url.searchParams.set('room', roomCode);
      copyText(url.toString(), '已複製邀請連結！傳給朋友就能直接加入');
    });

    els.leaveRoomBtn.addEventListener('click', leaveRoom);
    els.startGameBtn.addEventListener('click', () => {
      if (isHost) hostStartGame();
    });

    // Game settings (Host only)
    els.gametypeSelect.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!isHost) return;
        state.settings.gameType = btn.dataset.value;
        if (state.settings.gameType === 'turtle' && state.settings.timePerRound === 90) {
          state.settings.timePerRound = 180;
        }
        broadcastState();
        renderWaitingRoom();
      });
    });

    [els.categorySelect, els.turtleSourceSelect, els.scoreModeSelect, els.roundsSelect, els.timeSelect].filter(Boolean).forEach((sel) => {
      sel.addEventListener('change', () => {
        if (!isHost) return;
        state.settings.category = els.categorySelect.value;
        if (els.turtleSourceSelect) state.settings.turtleSource = els.turtleSourceSelect.value;
        state.settings.mode = els.scoreModeSelect.value;
        state.settings.rounds = parseInt(els.roundsSelect.value, 10);
        state.settings.timePerRound = parseInt(els.timeSelect.value, 10);
        broadcastState();
        renderWaitingRoom();
      });
    });

    // AI Config (Host local only)
    els.aiProviderSelect.addEventListener('change', () => {
      aiConfig.provider = els.aiProviderSelect.value;
      aiConfig.apiKey = getSavedKeyFor(aiConfig.provider);
      els.aiKeyInput.value = aiConfig.apiKey;
      localStorage.setItem('gt_ai_provider', aiConfig.provider);
      updateModelOptions();
      localStorage.setItem('gt_ai_model', aiConfig.model);
      updateAiHostLabel();
      broadcastState();
      renderWaitingRoom();
    });

    els.aiModelSelect.addEventListener('change', () => {
      aiConfig.model = els.aiModelSelect.value;
      localStorage.setItem('gt_ai_model', aiConfig.model);
      updateAiHostLabel();
      broadcastState();
      renderWaitingRoom();
    });

    els.aiKeyInput.addEventListener('input', () => {
      aiConfig.apiKey = els.aiKeyInput.value.trim();
      saveKeyFor(aiConfig.provider, aiConfig.apiKey);
      updateAiHostLabel();
      broadcastState();
    });

    els.testAiBtn.addEventListener('click', () => testAiConnection(els.testAiBtn));

    // Mid-game AI Config Modal (Host only)
    if (els.openAiModalBtn) {
      els.openAiModalBtn.addEventListener('click', openAiModal);
    }
    if (els.modalAiCloseBtn) {
      els.modalAiCloseBtn.addEventListener('click', closeAiModal);
    }
    if (els.aiModalOverlay) {
      els.aiModalOverlay.addEventListener('click', (e) => {
        if (e.target === els.aiModalOverlay) closeAiModal();
      });
    }
    if (els.modalAiProvider) {
      els.modalAiProvider.addEventListener('change', () => {
        aiConfig.provider = els.modalAiProvider.value;
        aiConfig.apiKey = getSavedKeyFor(aiConfig.provider);
        els.modalAiKey.value = aiConfig.apiKey;
        localStorage.setItem('gt_ai_provider', aiConfig.provider);
        updateModelOptionsFor(aiConfig.provider, els.modalAiModel, els.modalAiModelWrap, els.modalAiKeyWrap);
        localStorage.setItem('gt_ai_model', aiConfig.model);
        restoreAiConfigUI();
        broadcastState();
        render();
      });
    }
    if (els.modalAiModel) {
      els.modalAiModel.addEventListener('change', () => {
        aiConfig.model = els.modalAiModel.value;
        localStorage.setItem('gt_ai_model', aiConfig.model);
        restoreAiConfigUI();
        broadcastState();
        render();
      });
    }
    if (els.modalAiKey) {
      els.modalAiKey.addEventListener('input', () => {
        aiConfig.apiKey = els.modalAiKey.value.trim();
        saveKeyFor(aiConfig.provider, aiConfig.apiKey);
        restoreAiConfigUI();
        broadcastState();
        render();
      });
    }
    if (els.modalTestAiBtn) {
      els.modalTestAiBtn.addEventListener('click', () => testAiConnection(els.modalTestAiBtn));
    }
    if (els.modalAiSaveBtn) {
      els.modalAiSaveBtn.addEventListener('click', () => {
        aiConfig.provider = els.modalAiProvider.value;
        aiConfig.apiKey = els.modalAiKey.value.trim();
        if (aiConfig.provider !== 'offline') {
          aiConfig.model = els.modalAiModel.value;
        }
        localStorage.setItem('gt_ai_provider', aiConfig.provider);
        localStorage.setItem('gt_ai_model', aiConfig.model);
        saveKeyFor(aiConfig.provider, aiConfig.apiKey);
        restoreAiConfigUI();
        broadcastState();
        render();
        closeAiModal();
        showToast(`✅ 已更新為 ${state.aiHostLabel}`);
      });
    }

    // Game actions
    els.guessForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = els.guessInput.value.trim();
      if (!text) return;
      els.guessInput.value = '';
      sendAction({ type: 'MESSAGE', text });
    });

    els.requestHintBtn.addEventListener('click', () => sendAction({ type: 'REQUEST_HINT' }));
    els.skipRoundBtn.addEventListener('click', () => sendAction({ type: 'VOTE_SKIP' }));
    els.nextRoundNowBtn.addEventListener('click', () => {
      if (isHost && state.phase === 'round_end') advanceToNextRound();
    });
    if (els.endGameBtn) {
      els.endGameBtn.addEventListener('click', () => {
        if (isHost && (state.phase === 'playing' || state.phase === 'round_end')) {
          finishGame();
        }
      });
    }
    if (els.exitGameBtn) {
      els.exitGameBtn.addEventListener('click', () => {
        leaveRoom();
      });
    }

    els.playAgainBtn.addEventListener('click', () => {
      if (isHost) hostStartGame();
      else {
        sendAction({ type: 'REQUEST_REMATCH' });
        showToast('已通知房主再玩一局！');
      }
    });

    els.backLobbyBtn.addEventListener('click', () => {
      if (isHost) {
        state.phase = 'waiting';
        broadcastState();
        render();
      } else {
        leaveRoom();
      }
    });
  }

  // ===== Profile & Helpers =====
  function getValidatedName() {
    const raw = els.nicknameInput.value.trim();
    const name = raw || `玩家${Math.floor(100 + Math.random() * 899)}`;
    els.nicknameInput.value = name;
    localStorage.setItem('gt_name', name);
    return name;
  }

  function showLobbyError(msg) {
    if (!msg) {
      els.lobbyError.classList.add('hidden');
      els.lobbyError.textContent = '';
      return;
    }
    els.lobbyError.textContent = msg;
    els.lobbyError.classList.remove('hidden');
  }

  // ===== PeerJS Networking =====
  function handleCreateRoom() {
    if (typeof Peer === 'undefined') {
      showLobbyError('無法載入 PeerJS 連線模組，請確認網路連線後重新整理頁面。');
      return;
    }
    showLobbyError('');
    myName = getValidatedName();
    isHost = true;
    roomCode = String(Math.floor(100000 + Math.random() * 900000));

    setConnectionStatus('wait', '建立房間中…');
    els.createRoomBtn.disabled = true;

    cleanupPeer();
    peer = new Peer(PEER_PREFIX + roomCode, { debug: 1 });

    peer.on('open', (id) => {
      myId = id;
      els.createRoomBtn.disabled = false;
      setConnectionStatus('ok', `房主・房間 ${roomCode}`);

      state = createInitialState();
      updateAiHostLabel();
      state.phase = 'waiting';
      state.players = [{
        id: myId,
        name: myName,
        avatar: myAvatar,
        score: 0,
        isHost: true,
        correctCount: 0,
      }];
      render();
    });

    peer.on('connection', (conn) => {
      conn.on('data', (data) => handleHostReceive(conn, data));
      conn.on('close', () => handleGuestDisconnect(conn.peer));
      conn.on('error', () => handleGuestDisconnect(conn.peer));
    });

    peer.on('error', (err) => {
      els.createRoomBtn.disabled = false;
      setConnectionStatus('err', '連線錯誤');
      showLobbyError(`建立房間失敗：${err.type || err.message}`);
    });
  }

  function handleJoinRoom() {
    if (typeof Peer === 'undefined') {
      showLobbyError('無法載入 PeerJS 連線模組，請確認網路連線後重新整理頁面。');
      return;
    }
    const code = els.roomCodeInput.value.trim().replace(/[^a-zA-Z0-9]/g, '');
    if (!code) {
      showLobbyError('請輸入朋友提供的房間代碼！');
      return;
    }

    showLobbyError('');
    myName = getValidatedName();
    isHost = false;
    roomCode = code;

    setConnectionStatus('wait', '連線至房間中…');
    els.joinRoomBtn.disabled = true;

    cleanupPeer();
    peer = new Peer(undefined, { debug: 1 });

    peer.on('open', (id) => {
      myId = id;
      const conn = peer.connect(PEER_PREFIX + roomCode, { reliable: true });
      hostConn = conn;

      const connectTimeout = setTimeout(() => {
        if (!conn.open) {
          els.joinRoomBtn.disabled = false;
          setConnectionStatus('err', '連線逾時');
          showLobbyError('找不到該房間或房主已離線，請確認房間代碼是否正確。');
        }
      }, 9000);

      conn.on('open', () => {
        clearTimeout(connectTimeout);
        els.joinRoomBtn.disabled = false;
        setConnectionStatus('ok', `已連線・房間 ${roomCode}`);
        conn.send({ type: 'HELLO', name: myName, avatar: myAvatar });
      });

      conn.on('data', (data) => {
        if (data && data.type === 'STATE_SYNC') {
          state = data.state;
          render();
        } else if (data && data.type === 'SOUND') {
          playSound(data.sound);
        }
      });

      conn.on('close', () => {
        setConnectionStatus('err', '與房主斷線');
        showToast('與房主失去連線');
        leaveRoom();
      });

      conn.on('error', () => {
        clearTimeout(connectTimeout);
        els.joinRoomBtn.disabled = false;
        setConnectionStatus('err', '連線失敗');
        showLobbyError('連線失敗，請檢查房間代碼或網路狀態。');
      });
    });

    peer.on('error', (err) => {
      els.joinRoomBtn.disabled = false;
      setConnectionStatus('err', '連線錯誤');
      showLobbyError(`無法加入房間：${err.type === 'peer-unavailable' ? '找不到此房間代碼' : err.message}`);
    });
  }

  function cleanupPeer() {
    clearTimers();
    guestConns.clear();
    if (hostConn) {
      try { hostConn.close(); } catch (_) {}
      hostConn = null;
    }
    if (peer) {
      try { peer.destroy(); } catch (_) {}
      peer = null;
    }
  }

  function leaveRoom() {
    cleanupPeer();
    isHost = false;
    roomCode = '';
    state = createInitialState();
    setConnectionStatus('idle', '尚未連線');
    render();
  }

  function handleGuestDisconnect(peerId) {
    guestConns.delete(peerId);
    const leaving = state.players.find((p) => p.id === peerId);
    if (!leaving) return;
    state.players = state.players.filter((p) => p.id !== peerId);
    pushSystemMessage(`${leaving.avatar} ${leaving.name} 離開了房間`);
    broadcastState();
    render();
  }

  function sendAction(payload) {
    if (isHost) {
      handleHostAction(myId, payload);
    } else if (hostConn && hostConn.open) {
      hostConn.send(payload);
    }
  }

  function handleHostReceive(conn, data) {
    if (!data || !data.type) return;
    if (data.type === 'HELLO') {
      guestConns.set(conn.peer, conn);
      if (!state.players.find((p) => p.id === conn.peer)) {
        state.players.push({
          id: conn.peer,
          name: String(data.name || '朋友').slice(0, 14),
          avatar: data.avatar || '🐱',
          score: 0,
          isHost: false,
          correctCount: 0,
        });
      }
      pushSystemMessage(`${data.avatar || '🐱'} ${data.name || '朋友'} 加入了房間！`);
      broadcastState();
      render();
      return;
    }
    handleHostAction(conn.peer, data);
  }

  function broadcastState() {
    if (!isHost) return;
    const payload = { type: 'STATE_SYNC', state };
    guestConns.forEach((conn) => {
      if (conn.open) conn.send(payload);
    });
  }

  function broadcastSound(sound) {
    playSound(sound);
    if (!isHost) return;
    guestConns.forEach((conn) => {
      if (conn.open) conn.send({ type: 'SOUND', sound });
    });
  }

  // ===== Played Questions History (never repeat played questions) =====
  function getPlayedSet(gameType) {
    const key = gameType === 'turtle' ? 'gt_played_turtle' : 'gt_played_twentyq';
    try {
      const arr = JSON.parse(localStorage.getItem(key) || '[]');
      return new Set(Array.isArray(arr) ? arr : []);
    } catch (_) {
      return new Set();
    }
  }

  function markQuestionPlayed(gameType, q) {
    if (!q) return;
    const id = gameType === 'turtle' ? q.title : q.answer;
    if (!id) return;
    const key = gameType === 'turtle' ? 'gt_played_turtle' : 'gt_played_twentyq';
    const set = getPlayedSet(gameType);
    if (!set.has(id)) {
      set.add(id);
      localStorage.setItem(key, JSON.stringify([...set]));
    }
  }

  function copyPlayedQuestionsReport() {
    const tq = [...getPlayedSet('twentyq')];
    const ts = [...getPlayedSet('turtle')];
    const report = [
      `【已玩過題目紀錄】`,
      `20問已玩（${tq.length}題）：${tq.join('、') || '無'}`,
      `海龜湯已玩（${ts.length}題）：${ts.join('、') || '無'}`,
    ].join('\n');
    copyText(report, `已複製遊玩紀錄（20問 ${tq.length} 題、海龜湯 ${ts.length} 題），貼給 AI 即可換新題！`);
  }

  // ===== Host Game Flow =====
  function hostStartGame() {
    clearTimers();
    recordLastPlayedNow();
    updateAiHostLabel();

    let pool = [];
    if (state.settings.gameType === 'twentyq') {
      const bank = window.TWENTY_Q_BANK || [];
      pool = state.settings.category === 'all'
        ? [...bank]
        : bank.filter((q) => q.category === state.settings.category);
    } else {
      pool = [...(window.TURTLE_SOUP_BANK || [])];
    }

    const played = getPlayedSet(state.settings.gameType);
    const unplayed = pool.filter((q) => {
      const id = state.settings.gameType === 'turtle' ? q.title : q.answer;
      return !played.has(id);
    });
    if (unplayed.length > 0) {
      pool = unplayed;
    } else if (pool.length > 0) {
      showToast('此分類題庫已全部玩過！點上方「說明」可複製已玩清單請 AI 換新題');
    }

    pool = shuffleArray(pool);
    const isEndless = state.settings.rounds === 0;
    const count = isEndless ? pool.length : Math.min(state.settings.rounds, pool.length);

    state.deck = pool.slice(0, count);
    state.roundIndex = 0;
    state.messages = [];
    state.aiCallCount = 0;
    state.stats = { totalCorrect: 0, totalGuesses: 0, fastestSeconds: null };
    state.players.forEach((p) => {
      p.score = 0;
      p.correctCount = 0;
    });

    pushSystemMessage(`🎮 遊戲開始！目前由 ${state.aiHostLabel} 擔任主持人`);
    startRound();
  }

  async function generateAiTurtleSoup(usedTitles = []) {
    const useRealAi = hasAiConnection();
    if (!useRealAi) return null;

    const avoidList = usedTitles.slice(-12).join('、') || '無';
    const sysPrompt = [
      '你是頂級本格推理與高難度海龜湯出題大師（繁體中文）。',
      '請原創一道「高難度、多層反轉、邏輯嚴密、細思極恐或本格推理」的海龜湯題目。',
      '【嚴格禁止老梗】：絕對禁止雕像/冰雕/蠟像/娃娃/牆壁藏屍、人肉湯、床底/衣櫃有人、監視器循環畫面、夢境/精神病這類一秒就猜到的爛梗！',
      '【出題標準】：',
      '1. surface（湯面）：60~110字，表面看似日常卻充滿詭異矛盾，玩家無法一秒猜中，必須問 5~10 個是非題抽絲剝繭。',
      '2. truth（湯底）：80~160字，邏輯完全自洽、令人拍案叫絕的真相。',
      '3. keyFacts：1~2句破案核心要素。',
      '4. hints：1句不破梗的緊急補充說明。',
      `5. 不可與這些已出過的題目重複：${avoidList}`,
      '回傳嚴格 JSON：{"title":"4~8字標題","category":"高難度推理","surface":"湯面","truth":"湯底","keyFacts":["核心真相"],"keywords":["關鍵詞1","關鍵詞2"],"hints":["緊急補充說明"]}',
    ].join('\n');

    try {
      let text = '';
      if (aiConfig.provider === 'ollama') {
        const localSystem = [
          '你是繁體中文海龜湯作者，請創作一個有合理解釋的懸疑推理故事。',
          '必須填入實際故事內容，不能複製欄位說明或用佔位文字。',
          '輸出JSON物件，欄位：title為實際故事標題；category為推理；surface為60到110字謎面；truth為80到160字完整真相；keyFacts為關鍵事實字串陣列；keywords為關鍵詞陣列；hints為一則不洩底提示的陣列。',
          '湯面只描述看似矛盾的現象，湯底說明所有因果。避免夢境、精神病、人肉湯等老梗。',
          '故事必須是現實生活可能發生的事，只需一個明確反轉。禁止超自然、科幻、自創科技或違反物理的解釋。',
          `避免使用這些舊標題：${avoidList}`,
        ].join('\n');
        text = await callLocalAi(localSystem, '現在請寫出一篇完整的新故事，並以JSON回覆。', 1400);
      } else if (aiConfig.provider === 'gemini') {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(aiConfig.model)}:generateContent?key=${encodeURIComponent(aiConfig.apiKey)}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: sysPrompt }] },
            contents: [{ role: 'user', parts: [{ text: '請出一道全新高難度原創海龜湯題目。' }] }],
            generationConfig: { temperature: 0.9, maxOutputTokens: 520, responseMimeType: 'application/json' },
          }),
        });
        if (!res.ok) return null;
        const data = await res.json();
        text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      } else {
        const endpoint = OPENAI_COMPAT_ENDPOINTS[aiConfig.provider] || OPENAI_COMPAT_ENDPOINTS.groq;
        const headers = {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${aiConfig.apiKey}`,
        };
        if (aiConfig.provider === 'openrouter') {
          headers['HTTP-Referer'] = window.location.origin;
          headers['X-Title'] = 'Sheets Coop';
        }
        const makeBody = (useJsonFmt) => JSON.stringify({
          model: aiConfig.model,
          temperature: 0.9,
          max_tokens: 520,
          ...(useJsonFmt ? { response_format: { type: 'json_object' } } : {}),
          messages: [
            { role: 'system', content: sysPrompt },
            { role: 'user', content: '請出一道全新高難度原創海龜湯題目。' },
          ],
        });
        let res = await fetch(endpoint, { method: 'POST', headers, body: makeBody(true) });
        if (res.status === 400) {
          res = await fetch(endpoint, { method: 'POST', headers, body: makeBody(false) });
        }
        if (!res.ok) return null;
        const data = await res.json();
        text = data?.choices?.[0]?.message?.content || '';
      }
      const cleaned = String(text || '').replace(/```json|```/gi, '').trim();
      const match = cleaned.match(/\{[\s\S]*\}/);
      const parsed = JSON.parse(match ? match[0] : cleaned);
      if (!parsed.title || !parsed.surface || !parsed.truth) return null;
      state.aiCallCount += 1;
      return {
        title: String(parsed.title).slice(0, 20),
        category: String(parsed.category || 'AI 原創燒腦'),
        isAiGenerated: true,
        surface: String(parsed.surface),
        truth: String(parsed.truth),
        keyFacts: Array.isArray(parsed.keyFacts) && parsed.keyFacts.length ? parsed.keyFacts : [String(parsed.truth)],
        keywords: Array.isArray(parsed.keywords) && parsed.keywords.length ? parsed.keywords : [],
        hints: Array.isArray(parsed.hints) && parsed.hints.length ? parsed.hints : ['試著從主角的真實身分與現場環境著手提問。'],
      };
    } catch (_) {
      return null;
    }
  }

  async function startRound() {
    clearTimers();
    let q = state.deck[state.roundIndex];
    if (!q) {
      finishGame();
      return;
    }

    if (state.settings.gameType === 'turtle' && state.settings.turtleSource === 'ai') {
      state.phase = 'playing';
      state.aiThinking = true;
      pushSystemMessage('🤖 Copilot 正在現場原創高難度海龜湯題目…');
      broadcastState();
      render();
      const playedTitles = [...getPlayedSet('turtle')];
      const usedTitles = [...new Set([...playedTitles, ...state.deck.slice(0, state.roundIndex).map((item) => item.title).filter(Boolean)])];
      const aiQ = await generateAiTurtleSoup(usedTitles);
      if (aiQ) {
        state.deck[state.roundIndex] = aiQ;
        q = aiQ;
      } else {
        showToast('AI 原創題目生成失敗或未設定 Key，已自動改用內建高難度題庫');
      }
    }

    state.phase = 'playing';
    markQuestionPlayed(state.settings.gameType, q);
    state.timeLeft = state.settings.timePerRound;
    state.heat = 10;
    state.askCount = 0;
    state.unlockedHints = 0;
    state.aiThinking = false;
    state.roundWinner = null;
    state.roundTimedOut = false;
    state.roundSkipped = false;
    state.skipVotes = [];

    if (state.settings.gameType === 'twentyq') {
      pushAiMessage('partial', `Ticket #${state.roundIndex + 1} 已建檔，目標保密中。請開始提問或直接提交結論。`);
    } else {
      pushAiMessage('partial', `RCA 工單 #${state.roundIndex + 1} 已建立，請檢閱左側摘要並提出是非問題。`);
    }

    broadcastState();
    render();

    if (state.settings.timePerRound > 0) {
      timerInterval = setInterval(() => {
        if (state.phase !== 'playing') return;
        state.timeLeft = Math.max(0, state.timeLeft - 1);
        if (state.timeLeft <= 5 && state.timeLeft > 0) broadcastSound('tick');
        if (state.timeLeft <= 0) {
          endRound({ timedOut: true });
          return;
        }
        broadcastState();
        renderGameHudAndMeters();
      }, 1000);
    }
  }

  function handleHostAction(playerId, action) {
    const player = state.players.find((p) => p.id === playerId);
    if (!player) return;

    if (action.type === 'MESSAGE' && state.phase === 'playing') {
      const rawText = String(action.text || '').trim().slice(0, 80);
      if (!rawText) return;

      const helpReply = getHostHelpReply(rawText);
      if (!helpReply) {
        state.stats.totalGuesses += 1;
        state.askCount += 1;
      }
      recordLastPlayedNow();
      const q = state.deck[state.roundIndex];

      // 1. LOCAL FAST-PATH (0 API quota!) for 20 Questions exact match
      if (!helpReply && state.settings.gameType === 'twentyq' && isExactTwentyQMatch(rawText, q)) {
        awardWin(player, rawText, '太神啦！直接正中紅心 🎯');
        return;
      }

      // Push player's message immediately so both players see it in real time
      state.messages.push({
        id: Date.now() + Math.random(),
        type: 'guess',
        senderName: player.name,
        senderAvatar: player.avatar,
        text: rawText,
      });
      if (helpReply) pushAiMessage('help', helpReply);
      trimMessages();
      broadcastSound('pop');
      broadcastState();
      renderChat();

      if (helpReply) return;

      // Queue for AI Host (1.4s batching to save quota when both players type together!)
      queueForAiHost({ player, text: rawText });
    } else if (action.type === 'REQUEST_HINT' && state.phase === 'playing') {
      if (state.unlockedHints < 1) {
        state.unlockedHints = 1;
        pushSystemMessage(`${player.name} 展開了緊急補充說明`);
        broadcastState();
        renderGameHudAndMeters();
        renderChat();
      }
    } else if (action.type === 'VOTE_SKIP' && state.phase === 'playing') {
      if (!state.skipVotes.includes(player.id)) {
        state.skipVotes.push(player.id);
        pushSystemMessage(`⏭️ ${player.name} 選擇看真相 (${state.skipVotes.length}/${state.players.length})`);
      }
      if (state.skipVotes.length >= state.players.length) {
        endRound({ skipped: true });
      } else {
        broadcastState();
        render();
      }
    } else if (action.type === 'REQUEST_REMATCH' && state.phase === 'finished') {
      pushSystemMessage(`🔄 ${player.name} 想再玩一局！`);
      broadcastState();
      showToast(`${player.name} 想再玩一局！`);
    }
  }

  function awardWin(player, guessText, aiPraise) {
    const q = state.deck[state.roundIndex];
    const elapsed = state.settings.timePerRound > 0
      ? state.settings.timePerRound - state.timeLeft
      : state.askCount;

    if (state.settings.timePerRound > 0) {
      if (state.stats.fastestSeconds === null || elapsed < state.stats.fastestSeconds) {
        state.stats.fastestSeconds = elapsed;
      }
    }
    state.stats.totalCorrect += 1;
    state.heat = 100;

    const timeBonus = state.settings.timePerRound > 0 ? Math.floor(state.timeLeft * 0.8) : 40;
    const points = Math.max(50, 120 + timeBonus - state.unlockedHints * 20);

    if (state.settings.mode === 'coop') {
      state.players.forEach((p) => {
        p.score += points;
        if (p.id === player.id) p.correctCount += 1;
      });
    } else {
      player.score += points;
      player.correctCount += 1;
    }

    state.messages.push({
      id: Date.now() + Math.random(),
      type: 'correct',
      senderName: player.name,
      senderAvatar: player.avatar,
      text: guessText,
      badge: `+${points} 分！`,
    });
    if (aiPraise) pushAiMessage('solved', aiPraise);
    trimMessages();

    broadcastSound('correct');
    endRound({ winner: { id: player.id, name: player.name, avatar: player.avatar, points } });
  }

  // ===== Frugal AI Host Batching & Calling =====
  function getHostHelpReply(text) {
    const normalized = String(text || '').replace(/[\s？?！!。，,.～~]/g, '');
    if (/^(?:你好|您好|嗨|哈囉|哈啰|安安|早安|午安|晚安|hello|hi|hey)$/iu.test(normalized)) {
      return '你好！你可以針對題目問是非題，或直接說出你的推理。';
    }
    const hintRequest = /^(?:(?:請|拜託)?(?:可以|能不能|能|可不可以)?(?:給我|給|來)?(?:一點|個|一個)?(?:提示|線索)(?:一下|一點)?(?:嗎|嘛|吧|呢)?|(?:有沒有|有)(?:什麼|一點)?(?:提示|線索)(?:嗎|嘛|呢)?|(?:求|要)(?:提示|線索)|hint)$/iu;
    if (hintRequest.test(normalized)) {
      return state.unlockedHints > 0
        ? '補充說明已展開，請查看左側提示，也可以繼續問是非題。'
        : '需要提示可點「展開補充說明」，也可以繼續問是非題。';
    }
    if (/^(?:怎麼玩|怎麼問|要怎麼玩|我要怎麼問|玩法是什麼|help)$/iu.test(normalized)) {
      return '請針對題目提出能回答是或否的問題，或直接說出你的推理；需要提示可點「展開補充說明」。';
    }
    return '';
  }

  function queueForAiHost(entry) {
    pendingBatch.push(entry);
    state.aiThinking = true;
    broadcastState();
    renderChat();

    const useRealAi = hasAiConnection();
    const delayMs = useRealAi ? (state.players.length > 1 ? 450 : 50) : 150;

    clearTimeout(batchTimer);
    batchTimer = setTimeout(flushAiBatch, delayMs);
  }

  async function flushAiBatch() {
    if (state.phase !== 'playing' || pendingBatch.length === 0) {
      state.aiThinking = false;
      pendingBatch = [];
      return;
    }

    const batch = pendingBatch.splice(0, pendingBatch.length);
    const q = state.deck[state.roundIndex];
    const useRealAi = hasAiConnection();

    let result = null;
    if (useRealAi) {
      try {
        result = await callAiHostApi(batch, q);
        state.aiCallCount += result.aiCalls ?? 1;
      } catch (err) {
        console.warn('AI call failed, falling back to offline host:', err);
        showToast(`AI 連線異常（可點上方「API 設定」更換 Key，已暫時切換離線主持）：${err.message || '請檢查 Key'}`);
      }
    }

    if (!result) {
      result = evaluateOfflineHost(batch, q);
    }

    // Round might have ended while awaiting API
    if (state.phase !== 'playing') {
      state.aiThinking = false;
      return;
    }

    state.aiThinking = false;
    if (typeof result.heat === 'number' && !Number.isNaN(result.heat)) {
      state.heat = Math.max(5, Math.min(100, Math.round(result.heat)));
    }

    if (result.verdict === 'solved') {
      const solver = batch[batch.length - 1].player;
      awardWin(solver, batch[batch.length - 1].text, result.reply || '恭喜破案！真相大白 🎉');
      return;
    }

    pushAiMessage(result.verdict || 'partial', result.reply || '繼續追問看看！');
    broadcastState();
    renderGameHudAndMeters();
    renderChat();
  }

  async function callQwen35Host(batch, question) {
    const inputs = batch.map((entry) => entry.text).join('；');
    const wantsDirection = /還(?:差|缺)什麼|往哪(?:裡)?想|接下來(?:怎麼|往哪)|方向(?:對|正確)嗎/.test(inputs);
    const source = state.settings.gameType === 'turtle'
      ? `湯面：${question.surface}\n真相：${question.truth}`
      : `秘密答案：${question.answer}；分類：${question.category}；特徵：${(question.tags || []).join('、')}`;
    const recentGuesses = state.messages.filter((m) => m.type === 'guess').slice(-6).map((m) => m.text).join('；');
    let judgeCalls = 0;
    const resultFor = (verdict, hint = '') => {
      const result = parseAiJson(JSON.stringify({ verdict, hint, heat: state.heat }));
      result.aiCalls = judgeCalls;
      if (verdict !== 'close' && verdict !== 'solved') {
        result.heat = Math.max(state.heat, Math.min(70, state.heat + (verdict === 'yes' ? 4 : verdict === 'partial' ? 1 : 0)));
      }
      return result;
    };
    if (state.settings.gameType === 'twentyq' && isExactTwentyQMatch(inputs, question)) return resultFor('solved');
    const simpleQuestion = inputs.length < 32 && /[?？]|嗎|呢|是不是|是否|有沒有/.test(inputs);
    let assessment = '是';
    if (!wantsDirection) {
      const answerFormat = {
        type: 'object', properties: { answer: { type: 'string', enum: ['是', '不是', '未交代'] } }, required: ['answer'],
      };
      const answer = JSON.parse(await callLocalAi(
        '根據故事真相合理推論判斷問題。相符回答「是」，不符、矛盾或真相中未發生（例如問有沒有死人但沒死人）回答「不是」。除非問題完全無關故事或不是是非題，否則盡量回答「是」或「不是」，不要輕易選「未交代」。注意否定詞和人物，不可附和問題。真相：' + (state.settings.gameType === 'turtle' ? question.truth : source),
        inputs, 100, answerFormat));
      assessment = answer.answer;
      judgeCalls += 1;
      if (!['是', '不是', '未交代'].includes(assessment)) throw new Error('本地 AI 未提供有效的事實判斷');
      if (assessment === '不是') return resultFor('no');
      if (assessment === '未交代') return resultFor('irrelevant');
    }
    const progressFormat = {
      type: 'object', properties: {
        progress: { type: 'string', enum: ['尚未命中', '部分命中', '已解開'] },
        direction: { type: 'string', enum: ['', '還差事件動機', '還差人物身分', '還差人物關係', '還差物品用途', '還差事件順序', '還差發生方式', '還差現場環境', '還差關鍵因果'] },
      }, required: ['progress', 'direction'],
    };
    const progress = JSON.parse(await callLocalAi(
      '比較玩家推理與故事的核心真相。只要玩家已經說出關鍵物品、關鍵原因或主要真相（不需一字不漏），就選「已解開」；只猜到一點方向或相關詞彙才選「部分命中」；原因錯誤或無關是「尚未命中」。不要要求非關鍵枝節。部分命中時direction用10字內指出還缺什麼，其他情況留空。\n' + source + '\n核心要素：' + (question.keyFacts || [question.answer]).join('；'),
      `之前的玩家推理（可能有錯，需核對）：${recentGuesses || '無'}\n本次推理：${inputs}`, 140, progressFormat));
    judgeCalls += 1;
    if (!['尚未命中', '部分命中', '已解開'].includes(progress.progress)) throw new Error('本地 AI 未提供有效的破案判斷');
    if (wantsDirection && progress.progress === '已解開') return { verdict: 'help', heat: state.heat, aiCalls: judgeCalls, reply: '你已掌握核心，可以直接說出完整推理。' };
    if (progress.progress === '已解開') return resultFor('solved');
    if (progress.progress === '部分命中' && (!simpleQuestion || wantsDirection)) return resultFor('close', progress.direction || '還差關鍵因果');
    if (wantsDirection) return { verdict: 'help', heat: state.heat, aiCalls: judgeCalls, reply: '目前還沒有足夠的核心線索，可以先針對題目問是非題。' };
    return resultFor('yes');
  }

  async function callAiHostApi(batch, question) {
    if (aiConfig.provider === 'ollama' && aiConfig.model === 'qwen3.5:4b') {
      return callQwen35Host(batch, question);
    }
    const recentHistory = state.messages
      .filter((m) => m.type === 'guess' || m.type === 'ai')
      .slice(-6)
      .map((m) => (m.type === 'ai' ? `AI:${m.text}` : `${m.senderName}:${m.text}`))
      .join('\n');

    const newInputs = batch.map((b) => `${b.player.name}說：「${b.text}」`).join('；');

    let systemPrompt = '';
    if (state.settings.gameType === 'twentyq') {
      systemPrompt = [
        '你是「20問猜謎」繁體中文裁判。嚴格遵守：絕對禁止洩漏任何答案字眼、分類、特徵或額外提示！',
        `秘密答案：${question.answer}（分類：${question.category}，特徵：${(question.tags || []).join('、')}）`,
        '你只需要判斷玩家提問與秘密答案的關係，回傳嚴格 JSON：{"check":"內部核對(15字)","verdict":"yes|no|partial|irrelevant|close|solved","heat":0到100數字}',
        '只有當玩家明確猜中答案時 verdict 才設為 "solved"。',
      ].join('\n');
    } else {
      systemPrompt = [
        '你是邏輯嚴謹的「海龜湯」繁體中文裁判。嚴格以【湯底真相】為基準，禁止劇透具體答案。',
        `【湯面】：${question.surface}`,
        `【湯底真相】：${question.truth}`,
        `【破案核心要素】：${(question.keyFacts || []).join('；')}`,
        '【裁判規則】：',
        '1. 符合湯底 -> verdict="yes"；矛盾 -> verdict="no"；未提及且不影響破案 -> verdict="irrelevant"；對一半錯一半 -> verdict="partial"。',
        '2. 若玩家方向很接近或追問「還缺什麼」，verdict="close"，並在 hint 欄位用 10 字內只點出「還缺哪個面向」（例如「還差兇手身分」「還差如何進入」「還差背後動機」），絕對禁止說出具體答案名詞！',
        '3. 【破案條件】只要玩家已經說出事件的核心原因與關鍵真相（不需一字不漏、也不需把所有小細節都講完），就直接設 verdict="solved"，讓系統自動公布完整湯底！',
        '回傳嚴格 JSON：{"check":"內部核對(20字)","verdict":"yes|no|partial|irrelevant|close|solved","heat":0到100數字,"hint":"僅close時填10字內缺漏面向，其餘留空"}',
      ].join('\n');
    }

    const userPrompt = `最近對話：\n${recentHistory || '無'}\n\n最新輸入：${newInputs}`;

    if (aiConfig.provider === 'ollama') {
      const localPrompt = state.settings.gameType === 'twentyq'
        ? [
          '你是20問猜謎裁判。根據秘密答案，誠實回答玩家的是非問題。',
          `秘密答案：${question.answer}。分類：${question.category}。特徵：${(question.tags || []).join('、')}。`,
          '如果玩家提問的屬性符合答案，verdict=yes；不符合則no；無法判斷則partial；不相關則irrelevant。只有玩家直接猜出答案才是solved。',
          '例如秘密答案是蘋果：「是吃的嗎」->yes；「是交通工具嗎」->no；「答案是蘋果」->solved。',
          '回答是或否不算洩漏答案。不要在hint欄提供額外提示。',
          '只回傳JSON，包含verdict（單一英文值）、heat（0到100數字）、hint（空字串）。',
        ].join('\n')
        : [
          '你是海龜湯主持人。先理解玩家當句意圖，再依真相判斷，不要一律回答部分是。',
          `湯面：${question.surface}`,
          `真相：${question.truth}`,
          `核心要素：${(question.keyFacts || []).join('；')}`,
          'check先用一句話說明當句在問什麼，以及真相支持或否定它的依據。check僅供內部核對，不顯示給玩家。',
          '普通是非問題：真相支持yes，與真相矛盾no，未交代或與案情無關irrelevant。寒暄和無法理解的輸入也用irrelevant。',
          'partial只用於同一句明確同時包含正確和錯誤的主張。未知、不確定、打招呼都不能用partial。',
          '按上下文理解口語、同義詞和代詞，不要只比對字面。湯面是表象，湯底是真實狀況；問實際情況時依湯底回答。',
          '玩家提出推理：說中所有核心原因用solved，不要求枝節；說中部分核心但缺重要原因用close，hint指出缺漏面向；核心原因錯誤用no。',
          'close的hint必須從允許的方向中選一個，不得透露具體答案。普通是非問題的hint留空。',
          '過去AI的回覆可能有誤，必須獨立依湯底核對最新輸入，不能沿用先前判斷。只輸出指定JSON。',
        ].join('\n');
      const result = parseAiJson(await callLocalAi(localPrompt, userPrompt, 320));
      if (result.verdict !== 'close' && result.verdict !== 'solved') {
        // Ordinary yes/no answers are evidence, not proof that the puzzle is nearly solved.
        result.heat = Math.max(state.heat, Math.min(70, state.heat + (result.verdict === 'yes' ? 4 : result.verdict === 'partial' ? 1 : 0)));
      }
      return result;
    }

    if (aiConfig.provider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(aiConfig.model)}:generateContent?key=${encodeURIComponent(aiConfig.apiKey)}`;
      const makeBody = (withThinkingOff) => JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: state.settings.gameType === 'turtle' ? 0.2 : 0.4,
          maxOutputTokens: 160,
          responseMimeType: 'application/json',
          ...(withThinkingOff ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
        },
      });
      let res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: makeBody(true),
      });
      if (res.status === 400) {
        // Fallback if model does not support thinkingBudget: 0
        res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: makeBody(false),
        });
      }
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error?.message || `HTTP ${res.status}`);
      }
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      return parseAiJson(text);
    } else {
      // OpenAI-compatible (Groq / Cerebras / OpenRouter)
      const endpoint = OPENAI_COMPAT_ENDPOINTS[aiConfig.provider] || OPENAI_COMPAT_ENDPOINTS.groq;
      const headers = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${aiConfig.apiKey}`,
      };
      if (aiConfig.provider === 'openrouter') {
        headers['HTTP-Referer'] = window.location.origin;
        headers['X-Title'] = 'Sheets Coop';
      }
      const makeBody = (useJsonFmt) => JSON.stringify({
        model: aiConfig.model,
        temperature: state.settings.gameType === 'turtle' ? 0.2 : 0.4,
        max_tokens: 260,
        ...(useJsonFmt ? { response_format: { type: 'json_object' } } : {}),
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      });
      let res = await fetch(endpoint, { method: 'POST', headers, body: makeBody(true) });
      if (res.status === 400) {
        res = await fetch(endpoint, { method: 'POST', headers, body: makeBody(false) });
      }
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error?.message || `HTTP ${res.status}`);
      }
      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content || '';
      return parseAiJson(text);
    }
  }

  const STRICT_REPLIES = {
    yes: '是。',
    no: '不是。',
    partial: '部分是。',
    irrelevant: '無關。',
    close: '非常接近了！',
    solved: '恭喜猜中！',
  };

  function parseAiJson(raw) {
    const cleaned = String(raw || '').replace(/```json|```/gi, '').trim();
    const match = cleaned.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(match ? match[0] : cleaned);
    if (!VERDICT_META[parsed.verdict] || parsed.verdict === 'help') {
      throw new Error('AI 未提供有效的裁判結果，請重試');
    }
    const verdict = parsed.verdict;
    const hintText = String(parsed.hint || '').trim().slice(0, 18);
    const reply = (verdict === 'close' && hintText)
      ? `非常接近了！（${hintText}）`
      : (STRICT_REPLIES[verdict] || '部分是。');
    return {
      verdict,
      heat: verdict === 'solved' ? 100 : verdict === 'close'
        ? Math.max(80, Math.min(95, Number(parsed.heat) || 80))
        : Number(parsed.heat ?? state.heat),
      reply,
    };
  }

  async function testAiConnection(btnEl = els.testAiBtn) {
    if (aiConfig.provider === 'offline') {
      showToast('目前為零額度離線模式，無需測試 API！');
      return;
    }
    if (aiConfig.provider !== 'ollama' && !aiConfig.apiKey.trim()) {
      showToast('請先貼上 API Key 再測試！');
      return;
    }
    btnEl.disabled = true;
    btnEl.textContent = '測試中…';
    const oldType = state.settings.gameType;
    try {
      if (aiConfig.provider === 'groq' || aiConfig.provider === 'chatanywhere') {
        const list = await fetchProviderModels(aiConfig.provider, aiConfig.apiKey);
        if (list.length > 0 && !list.includes(aiConfig.model)) {
          aiConfig.model = list[0];
          localStorage.setItem('gt_ai_model', aiConfig.model);
        }
      }
      const dummyQ = { answer: '蘋果', category: '水果', tags: ['紅', '甜'] };
      state.settings.gameType = 'twentyq';
      const r = await callAiHostApi([{ player: { name: '測試' }, text: '是吃的嗎？' }], dummyQ);
      showToast(`✅ 連線成功（${aiConfig.model}）！AI 回覆：「${r.reply}」`);
    } catch (err) {
      showToast(`❌ 測試失敗：${err.message}`);
    } finally {
      state.settings.gameType = oldType;
      btnEl.disabled = false;
      btnEl.textContent = '測試連線';
    }
  }

  // ===== Zero-Quota Smart Offline Host Fallback =====
  function evaluateOfflineHost(batch, question) {
    const combined = batch.map((b) => b.text).join(' ');
    const norm = normalize(combined);

    if (state.settings.gameType === 'twentyq') {
      const t = question.traits || {};
      const checks = [
        { re: /吃|食物|料理|美食|喝|飲料/, val: t.edible || t.drink, yes: '沒錯，這東西可以入口！', no: '不行啦，這東西不能吃喔 😂' },
        { re: /飲料|喝/, val: t.drink, yes: '賓果！是喝的沒錯 🧋', no: '不是飲料喔～' },
        { re: /活|動物|生物|會動/, val: t.alive, yes: '答對了，它是有生命的！', no: '它不是活的生物喔！' },
        { re: /甜/, val: t.sweet, yes: '對，通常是甜甜的味道！', no: '它不是甜的～' },
        { re: /台灣|夜市/, val: t.taiwan, yes: '跟台灣超有關係！', no: '不一定跟台灣有關喔～' },
        { re: /大|比手機大/, val: t.big, yes: '體型蠻大的，比手機大得多！', no: '不算太大喔～' },
        { re: /人造|發明|買/, val: t.humanMade, yes: '是的，這是人類做出來的！', no: '這不是人造物，比較偏自然界喔！' },
      ];

      for (const c of checks) {
        if (c.re.test(combined)) {
          const bump = c.val ? 14 : 6;
          return { verdict: c.val ? 'yes' : 'no', heat: Math.min(88, state.heat + bump), reply: c.val ? c.yes : c.no };
        }
      }

      // Check tag hits
      const hits = (question.tags || []).filter((tag) => norm.includes(normalize(tag)));
      if (hits.length > 0) {
        return {
          verdict: 'close',
          heat: Math.min(92, state.heat + 20),
          reply: `🔥 抓到關鍵字「${hits[0]}」了！非常接近，再往這個方向猜！`,
        };
      }

      // Partial char overlap with answer
      const ans = normalize(question.answer);
      const common = [...norm].filter((ch) => ans.includes(ch)).length;
      if (common >= 1 && norm.length <= 8) {
        return {
          verdict: 'close',
          heat: Math.min(95, state.heat + 22),
          reply: '🔥 哎呀！你的猜測裡已經有字跟答案重疊了，快猜到了！',
        };
      }

      return {
        verdict: 'no',
        heat: Math.min(80, state.heat + 4),
        reply: '嗯～還沒命中重點，試試問「是吃的嗎？」「會動嗎？」或點下方提示吧！（貼上免費 Gemini Key 可開啟全自由 AI 對話）',
      };
    } else {
      // Turtle soup offline keyword evaluation (stricter: require >= 2 keyword hits)
      const kws = question.keywords || [];
      const hits = kws.filter((kw) => norm.includes(normalize(kw)));
      const need = kws.length >= 2 ? 2 : 1;
      if (hits.length >= need) {
        return {
          verdict: 'solved',
          heat: 100,
          reply: `命中關鍵真相（${hits.slice(0, 2).join('、')}），公布完整結論！`,
        };
      }
      if (hits.length === 1) {
        return {
          verdict: 'close',
          heat: Math.min(88, state.heat + 22),
          reply: '方向非常接近！但還差關鍵細節，試著把完整原因說清楚！',
        };
      }
      return {
        verdict: 'irrelevant',
        heat: Math.min(70, state.heat + 5),
        reply: '此方向與核心關聯較低，可換個方向提問。',
      };
    }
  }

  function endRound({ winner = null, timedOut = false, skipped = false }) {
    clearTimers();
    state.phase = 'round_end';
    state.aiThinking = false;
    state.roundWinner = winner;
    state.roundTimedOut = timedOut;
    state.roundSkipped = skipped;
    state.nextRoundIn = state.settings.gameType === 'turtle' ? 8 : 5;

    if (timedOut || skipped) broadcastSound('buzzer');
    broadcastState();
    render();

    timerInterval = setInterval(() => {
      state.nextRoundIn -= 1;
      if (state.nextRoundIn <= 0) {
        advanceToNextRound();
      } else {
        broadcastState();
        renderRoundOverlay();
      }
    }, 1000);
  }

  function advanceToNextRound() {
    clearTimers();
    state.roundIndex += 1;
    if (state.settings.rounds === 0 && state.roundIndex >= state.deck.length) {
      // Endless mode: reshuffle bank and append a fresh batch
      let pool = [];
      if (state.settings.gameType === 'twentyq') {
        const bank = window.TWENTY_Q_BANK || [];
        pool = state.settings.category === 'all'
          ? [...bank]
          : bank.filter((q) => q.category === state.settings.category);
      } else {
        pool = [...(window.TURTLE_SOUP_BANK || [])];
      }
      state.deck = state.deck.concat(shuffleArray(pool));
    }
    if (state.settings.rounds !== 0 && state.roundIndex >= state.deck.length) {
      finishGame();
    } else {
      startRound();
    }
  }

  function finishGame() {
    clearTimers();
    state.phase = 'finished';
    broadcastSound('correct');
    broadcastState();
    render();
  }

  function clearTimers() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    if (batchTimer) {
      clearTimeout(batchTimer);
      batchTimer = null;
    }
    pendingBatch = [];
  }

  function pushSystemMessage(text) {
    state.messages.push({ id: Date.now() + Math.random(), type: 'system', text });
    trimMessages();
  }

  function pushAiMessage(verdict, text) {
    state.messages.push({ id: Date.now() + Math.random(), type: 'ai', verdict, text });
    trimMessages();
  }

  function trimMessages() {
    if (state.messages.length > 70) state.messages = state.messages.slice(-70);
  }

  function normalize(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/[\s。，、！？.,!?\-_'"「」『』()（）嗎呢吧啊喔]/g, '');
  }

  function isExactTwentyQMatch(rawText, q) {
    const g = normalize(rawText).replace(/^是/, '');
    if (!g) return false;
    const candidates = [q.answer, ...(q.aliases || [])].map(normalize).filter(Boolean);
    return candidates.includes(g);
  }

  // ===== Rendering =====
  function render() {
    Object.values(screens).forEach((s) => s.classList.remove('active'));

    els.aiUsagePill.classList.toggle('hidden', state.phase === 'lobby' || state.phase === 'waiting');
    els.aiUsageText.textContent = `AI 呼叫：${state.aiCallCount} 次`;
    if (els.openAiModalBtn) {
      els.openAiModalBtn.classList.toggle('hidden', !isHost || state.phase === 'lobby' || state.phase === 'waiting');
    }

    if (state.phase === 'lobby') {
      screens.lobby.classList.add('active');
    } else if (state.phase === 'waiting') {
      screens.waiting.classList.add('active');
      renderWaitingRoom();
    } else if (state.phase === 'playing' || state.phase === 'round_end') {
      screens.game.classList.add('active');
      renderGameScreen();
    } else if (state.phase === 'finished') {
      screens.result.classList.add('active');
      renderResultScreen();
    }
  }

  function renderWaitingRoom() {
    els.displayRoomCode.textContent = roomCode;
    els.playersList.innerHTML = '';

    state.players.forEach((p) => {
      const row = document.createElement('div');
      row.className = 'player-row';
      row.innerHTML = `
        <div class="player-info">
          <span class="player-avatar">${p.avatar}</span>
          <span>${escapeHtml(p.name)}${p.id === myId ? '（你）' : ''}</span>
        </div>
        <span class="badge ${p.isHost ? 'badge-primary' : 'badge-accent'}">${p.isHost ? '房主' : '已就緒'}</span>
      `;
      els.playersList.appendChild(row);
    });

    els.waitingHint.textContent = state.players.length < 2
      ? '等待朋友輸入代碼加入中…（房主也可先按「開始遊戲」單人測試！）'
      : '兩位玩家都已連線！房主可以隨時開始遊戲 🎉';

    els.startGameBtn.classList.toggle('hidden', !isHost);
    els.settingsLockNote.textContent = isHost ? '' : '（僅房主可調整）';

    els.gametypeSelect.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.value === state.settings.gameType);
      btn.disabled = !isHost;
    });

    const isTurtle = state.settings.gameType === 'turtle';
    els.gametypeDesc.textContent = isTurtle
      ? '網頁出一個懸疑謎面，你跟朋友輪流問是非題，AI 主持人回答「是／不是／接近了」帶你們揭開真相！'
      : '網頁抽一個神秘目標，你們自由發問「是吃的嗎？」「會動嗎？」，AI 主持人即時吐槽並給冷熱度提示！';

    if (els.categoryWrap) els.categoryWrap.classList.toggle('hidden', isTurtle);
    if (els.turtleSourceWrap) els.turtleSourceWrap.classList.toggle('hidden', !isTurtle);
    if (els.turtleSourceSelect) {
      els.turtleSourceSelect.value = state.settings.turtleSource || 'bank';
      els.turtleSourceSelect.disabled = !isHost;
    }
    els.categorySelect.value = state.settings.category;
    els.scoreModeSelect.value = state.settings.mode;
    els.roundsSelect.value = String(state.settings.rounds);
    els.timeSelect.value = String(state.settings.timePerRound);

    [els.categorySelect, els.scoreModeSelect, els.roundsSelect, els.timeSelect].forEach((el) => {
      el.disabled = !isHost;
    });

    els.aiConfigBox.classList.toggle('hidden', !isHost);
    els.guestAiBadge.classList.toggle('hidden', isHost);
    if (!isHost) {
      els.guestAiBadge.textContent = `目前房間主持人：${state.aiHostLabel}`;
    }
  }

  function renderGameScreen() {
    const q = state.deck[state.roundIndex];
    if (!q) return;

    const isTurtle = state.settings.gameType === 'turtle';

    if (lastRenderedRound !== state.roundIndex) {
      lastRenderedRound = state.roundIndex;
      lastOverlayShown = false;
      renderQuickChips();
      els.guessInput.placeholder = isTurtle
        ? '問是非題（如：主角是人嗎？）或直接說出你的推理真相！'
        : '自由提問（如：是吃的嗎？）或直接猜答案！';
      els.guessInput.focus();
    }

    els.hudModeBadge.textContent = isTurtle ? '根因分析 (RCA)' : '規格推導 (20Q)';
    if (els.endGameBtn) els.endGameBtn.classList.toggle('hidden', !isHost);
    els.aiModeTag.textContent = state.aiHostLabel;
    const fCell = $('formula-cell-ref');
    const fContent = $('formula-content');
    if (fCell) fCell.textContent = `B${state.roundIndex + 2}`;
    if (fContent) {
      fContent.textContent = isTurtle
        ? `=VLOOKUP("RCA-${String(state.roundIndex + 1).padStart(3, '0')}", 異常根因資料庫!A2:F50, 3, FALSE)`
        : `=INDEX(規格對照表!B2:B100, MATCH(A${state.roundIndex + 2}, 規格對照表!A2:A100, 0))`;
    }
    els.roundPill.textContent = state.settings.rounds === 0
      ? `Ticket #${state.roundIndex + 1} (無限)`
      : `Ticket #${state.roundIndex + 1} / ${state.deck.length}`;
    els.qCategory.textContent = isTurtle ? (q.isAiGenerated ? '✨ AI 原創' : '異常案件') : '機密目標';

    if (isTurtle) {
      els.qTitle.classList.add('hidden');
      els.qPrompt.textContent = q.surface;
      els.heatLabel.textContent = '根因釐清進度';
    } else {
      els.qTitle.classList.add('hidden');
      els.qPrompt.textContent = '目標規格已建檔（主題與字數保密中）。\n請於右側討論串自由提問以縮小範圍，或直接提交結論。';
      els.heatLabel.textContent = '條件收斂進度';
    }

    renderGameHudAndMeters();
    renderRoundOverlay();
    renderChat();
  }

  function renderQuickChips() {
    const chips = QUICK_CHIPS[state.settings.gameType] || [];
    els.quickChips.innerHTML = '';
    chips.forEach((text) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quick-chip';
      btn.textContent = text;
      btn.addEventListener('click', () => {
        if (state.phase === 'playing') sendAction({ type: 'MESSAGE', text });
      });
      els.quickChips.appendChild(btn);
    });
  }

  function renderGameHudAndMeters() {
    els.hudPlayers.innerHTML = '';
    const maxScore = state.players.reduce((m, p) => Math.max(m, p.score), 0);
    state.players.forEach((p) => {
      const isLeader = maxScore > 0 && p.score === maxScore;
      const card = document.createElement('div');
      card.className = 'hud-player';
      card.innerHTML = `
        <span class="player-avatar">${escapeHtml(p.avatar)}</span>
        <span>${isLeader ? '👑 ' : ''}${escapeHtml(p.name)}</span>
        <span class="hud-player-score">${p.score}</span>
      `;
      els.hudPlayers.appendChild(card);
    });

    if (state.settings.timePerRound > 0) {
      els.timerText.textContent = state.timeLeft;
      const pct = Math.max(0, Math.min(100, (state.timeLeft / state.settings.timePerRound) * 100));
      els.timerBarFill.style.width = `${pct}%`;
      const isUrgent = state.timeLeft <= 10;
      els.timerText.classList.toggle('urgent', isUrgent);
      els.timerBarFill.classList.toggle('urgent', isUrgent);
    } else {
      els.timerText.textContent = '♾️';
      els.timerBarFill.style.width = '100%';
      els.timerText.classList.remove('urgent');
      els.timerBarFill.classList.remove('urgent');
    }

    els.qMeta.textContent = `已提問：${state.askCount} 次`;
    els.heatBarFill.style.width = `${state.heat}%`;
    els.heatStatus.textContent = getHeatLabel(state.heat);

    const q = state.deck[state.roundIndex];
    if (!q) return;
    els.hintChips.forEach((chip, i) => {
      if (!chip) return;
      if (i < state.unlockedHints) {
        chip.className = 'hint-chip unlocked';
        chip.textContent = `緊急補充說明：${q.hints[0] || '無'}`;
      } else {
        chip.className = 'hint-chip locked';
        chip.textContent = '緊急補充說明（限 1 次，尚未展開）';
      }
    });
    els.requestHintBtn.disabled = state.unlockedHints >= 1 || state.phase !== 'playing';
  }

  function getHeatLabel(heat) {
    if (heat >= 90) return '已定位核心結論';
    if (heat >= 70) return '高度收斂・方向正確';
    if (heat >= 45) return '方向逐步明確';
    if (heat >= 25) return '尚待進一步釐清';
    return '初期釐清';
  }

  function renderRoundOverlay() {
    const q = state.deck[state.roundIndex];
    if (!q || state.phase !== 'round_end') {
      els.roundOverlay.classList.add('hidden');
      lastOverlayShown = false;
      return;
    }

    const isTurtle = state.settings.gameType === 'turtle';
    els.roundOverlay.classList.remove('hidden');
    els.roundAnswerText.textContent = isTurtle ? q.title : q.answer;
    els.roundTruthDetail.textContent = isTurtle ? q.truth : '';
    els.roundTruthDetail.classList.toggle('hidden', !isTurtle);
    els.nextRoundNowBtn.classList.toggle('hidden', !isHost);

    els.roundNextCountdown.textContent = (state.settings.rounds !== 0 && state.roundIndex + 1 >= state.deck.length)
      ? `${state.nextRoundIn} 秒後產出結案報告…`
      : `${state.nextRoundIn} 秒後切換至下一件工單…`;

    if (state.roundWinner) {
      els.roundResultEmoji.textContent = '已結案';
      els.roundResultTitle.textContent = `[${state.roundWinner.avatar}] ${state.roundWinner.name} 完成確認（+${state.roundWinner.points}）`;
    } else if (state.roundSkipped) {
      els.roundResultEmoji.textContent = '已關閉';
      els.roundResultTitle.textContent = '檢視最終結論';
    } else {
      els.roundResultEmoji.textContent = '已逾時';
      els.roundResultTitle.textContent = '超過 SLA 時限';
    }
  }

  function renderChat() {
    els.chatFeed.innerHTML = '';
    state.messages.forEach((m) => {
      const div = document.createElement('div');
      if (m.type === 'system') {
        div.className = 'msg msg-system';
        div.textContent = m.text;
      } else if (m.type === 'ai') {
        const vm = VERDICT_META[m.verdict] || VERDICT_META.partial;
        div.className = 'msg msg-ai';
        div.innerHTML = `
          <div class="msg-meta">
            <span class="msg-sender">Copilot 助理</span>
            <span class="verdict-pill ${vm.cls}">${vm.label}</span>
          </div>
          <div>${escapeHtml(m.text)}</div>
        `;
      } else {
        div.className = `msg ${m.type === 'correct' ? 'msg-correct' : ''}`;
        div.innerHTML = `
          <div class="msg-meta">
            <span class="msg-sender">${m.senderAvatar || ''} ${escapeHtml(m.senderName || '')}</span>
            ${m.badge ? `<span>${escapeHtml(m.badge)}</span>` : ''}
          </div>
          <div>${escapeHtml(m.text)}</div>
        `;
      }
      els.chatFeed.appendChild(div);
    });
    els.aiTyping.classList.toggle('hidden', !state.aiThinking);
    els.chatFeed.scrollTop = els.chatFeed.scrollHeight;
  }

  function renderResultScreen() {
    const sorted = [...state.players].sort((a, b) => b.score - a.score);
    const topScore = sorted[0]?.score || 0;
    const totalCount = state.settings.rounds === 0 ? Math.max(state.stats.totalCorrect, state.roundIndex + 1) : state.deck.length;

    if (state.settings.mode === 'coop') {
      els.finalTrophy.textContent = '👑 COMPLETED';
      els.finalHeadline.textContent = '本批次議題結案報告';
      els.finalSub.textContent = `團隊共解決 ${state.stats.totalCorrect} / ${totalCount} 件工單・API 呼叫 ${state.aiCallCount} 次`;
    } else {
      const winners = sorted.filter((p) => p.score === topScore && topScore > 0);
      els.finalTrophy.textContent = winners.length > 0 ? '👑 WINNER' : 'SUMMARY';
      els.finalHeadline.textContent = winners.length === 0
        ? '本批次議題結案報告'
        : winners.length > 1
          ? `👑 並列第一：${winners.map((w) => w.name).join('、')}`
          : `👑 冠軍：[${winners[0].avatar}] ${winners[0].name}`;
      els.finalSub.textContent = `最高分：${topScore} pt・API 呼叫 ${state.aiCallCount} 次`;
    }

    els.finalScoreboard.innerHTML = '';
    sorted.forEach((p, idx) => {
      const isWinner = topScore > 0 && p.score === topScore;
      const row = document.createElement('div');
      row.className = 'final-row' + (isWinner ? ' winner' : '');
      row.innerHTML = `
        <span>${isWinner ? '👑 ' : ''}#${idx + 1} [${escapeHtml(p.avatar)}] ${escapeHtml(p.name)}</span>
        <span>${p.score} pt（結案 ${p.correctCount} 件）</span>
      `;
      els.finalScoreboard.appendChild(row);
    });

    els.finalStats.innerHTML = `
      <div class="stat-box">
        <div class="stat-val">${state.stats.totalCorrect}/${totalCount}</div>
        <div class="muted small">已結案工單</div>
      </div>
      <div class="stat-box">
        <div class="stat-val">${state.stats.totalGuesses}</div>
        <div class="muted small">總討論則數</div>
      </div>
      <div class="stat-box">
        <div class="stat-val">${state.aiCallCount}</div>
        <div class="muted small">API 呼叫次數</div>
      </div>
    `;
  }

  // ===== Utilities =====
  function setConnectionStatus(type, text) {
    els.connPill.className = `conn-pill status-${type}`;
    els.connText.textContent = text;
  }

  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove('hidden');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => els.toast.classList.add('hidden'), 3000);
  }

  async function copyText(text, successMsg) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(successMsg);
    } catch (_) {
      showToast('複製失敗，請手動選取複製');
    }
  }

  function shuffleArray(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ===== Web Audio Sound Effects =====
  function playSound(kind) {
    if (muted) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);

      if (kind === 'correct') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(659.25, now + 0.08);
        osc.frequency.setValueAtTime(783.99, now + 0.16);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
        osc.start(now);
        osc.stop(now + 0.42);
      } else if (kind === 'pop') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(600, now + 0.06);
        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
        osc.start(now);
        osc.stop(now + 0.07);
      } else if (kind === 'tick') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, now);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        osc.start(now);
        osc.stop(now + 0.05);
      } else if (kind === 'buzzer') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(190, now);
        osc.frequency.linearRampToValueAtTime(140, now + 0.28);
        gain.gain.setValueAtTime(0.1, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        osc.start(now);
        osc.stop(now + 0.3);
      }
    } catch (_) {}
  }

  // Stealth office mode: disable flashy confetti
  function launchConfetti() {}

  init();
})();
