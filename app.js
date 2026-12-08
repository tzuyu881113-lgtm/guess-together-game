(() => {
  'use strict';

  const AVATARS = ['🦊', '🐱', '🐼', '🐸', '🦁', '🐙', '🦄', '🐧'];
  const PEER_PREFIX = 'guess-together-tw-';

  const QUICK_CHIPS = {
    twentyq: ['是吃的嗎？', '是活的嗎？', '比手機大嗎？', '跟台灣有關嗎？', '是人造的嗎？', '是甜的嗎？'],
    turtle: ['跟意外有關嗎？', '有第三人在場嗎？', '跟主角職業有關嗎？', '跟某個物品有關嗎？', '主角是人類嗎？'],
  };

  const VERDICT_META = {
    yes: { label: '✅ 是', cls: 'verdict-yes' },
    no: { label: '❌ 不是', cls: 'verdict-no' },
    partial: { label: '🟡 部分正確', cls: 'verdict-partial' },
    irrelevant: { label: '🤷 不重要', cls: 'verdict-irrelevant' },
    close: { label: '🔥 超接近！', cls: 'verdict-close' },
    solved: { label: '🎉 破案答對！', cls: 'verdict-solved' },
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
    connPill: $('conn-pill'),
    connText: $('conn-text'),
    muteBtn: $('mute-btn'),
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
    twentyqOptions: $('twentyq-options'),
    categorySelect: $('category-select'),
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
    qCategory: $('q-category'),
    qMeta: $('q-meta'),
    qTitle: $('q-title'),
    qPrompt: $('q-prompt'),
    heatLabel: $('heat-label'),
    heatStatus: $('heat-status'),
    heatBarFill: $('heat-bar-fill'),
    hintChips: [$('hint-0'), $('hint-1'), $('hint-2')],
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
  let muted = false;
  let audioCtx = null;

  // Host-only local AI config (NEVER synced to guests)
  let savedModel = localStorage.getItem('gt_ai_model') || 'gemini-3.5-flash-lite';
  if (savedModel === 'gemini-2.5-flash-lite' || savedModel === 'gemini-2.5-flash') {
    savedModel = 'gemini-3.5-flash-lite';
    localStorage.setItem('gt_ai_model', savedModel);
  }
  let aiConfig = {
    provider: localStorage.getItem('gt_ai_provider') || 'gemini',
    model: savedModel,
    apiKey: localStorage.getItem('gt_ai_key') || '',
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
        gameType: 'twentyq', // twentyq | turtle
        mode: 'coop',        // coop | versus
        category: 'all',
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
    checkUrlRoom();
    bindEvents();
    setConnectionStatus('idle', '尚未連線');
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

  function restoreProfile() {
    const savedName = localStorage.getItem('gt_name');
    const savedAvatar = localStorage.getItem('gt_avatar');
    if (savedName) els.nicknameInput.value = savedName;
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

  function updateModelOptions() {
    const p = aiConfig.provider;
    els.aiModelWrap.classList.toggle('hidden', p === 'offline');
    els.aiKeyWrap.classList.toggle('hidden', p === 'offline');

    if (p === 'gemini') {
      els.aiModelSelect.innerHTML = `
        <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite（最新最省）</option>
        <option value="gemini-3.5-flash">gemini-3.5-flash（更聰明）</option>
      `;
      if (!aiConfig.model.startsWith('gemini-3.5')) aiConfig.model = 'gemini-3.5-flash-lite';
    } else if (p === 'groq') {
      els.aiModelSelect.innerHTML = `
        <option value="llama-3.1-8b-instant">llama-3.1-8b-instant（免費極速）</option>
        <option value="llama-3.3-70b-versatile">llama-3.3-70b-versatile（高智商）</option>
      `;
      if (!aiConfig.model.startsWith('llama')) aiConfig.model = 'llama-3.1-8b-instant';
    }
    els.aiModelSelect.value = aiConfig.model;
  }

  function updateAiHostLabel() {
    if (aiConfig.provider === 'offline' || !aiConfig.apiKey.trim()) {
      state.aiHostLabel = '🧠 離線智慧主持人（0 額度）';
    } else if (aiConfig.provider === 'gemini') {
      state.aiHostLabel = `🤖 Gemini (${aiConfig.model})`;
    } else {
      state.aiHostLabel = `⚡ Groq (${aiConfig.model})`;
    }
  }

  function checkUrlRoom() {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    if (code) {
      els.roomCodeInput.value = code.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10);
    }
  }

  function bindEvents() {
    els.muteBtn.addEventListener('click', () => {
      muted = !muted;
      els.muteBtn.textContent = muted ? '🔇' : '🔊';
      showToast(muted ? '已靜音' : '音效已開啟');
    });

    els.createRoomBtn.addEventListener('click', handleCreateRoom);
    els.joinRoomBtn.addEventListener('click', handleJoinRoom);
    els.roomCodeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleJoinRoom();
    });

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

    [els.categorySelect, els.scoreModeSelect, els.roundsSelect, els.timeSelect].forEach((sel) => {
      sel.addEventListener('change', () => {
        if (!isHost) return;
        state.settings.category = els.categorySelect.value;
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
      localStorage.setItem('gt_ai_key', aiConfig.apiKey);
      updateAiHostLabel();
      broadcastState();
    });

    els.testAiBtn.addEventListener('click', testAiConnection);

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

  // ===== Host Game Flow =====
  function hostStartGame() {
    clearTimers();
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

    pool = shuffleArray(pool);
    const count = Math.min(state.settings.rounds, pool.length);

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

  function startRound() {
    clearTimers();
    const q = state.deck[state.roundIndex];
    if (!q) {
      finishGame();
      return;
    }

    state.phase = 'playing';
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
      pushAiMessage('partial', `第 ${state.roundIndex + 1} 題已鎖定！分類是「${q.category}」，快來問我問題或直接猜吧！`);
    } else {
      pushAiMessage('partial', `海龜湯《${q.title}》開鍋！請看左邊的謎面，開始問我是非題來抽絲剝繭吧 🐢`);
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

      state.stats.totalGuesses += 1;
      state.askCount += 1;
      const q = state.deck[state.roundIndex];

      // 1. LOCAL FAST-PATH (0 API quota!) for 20 Questions exact match
      if (state.settings.gameType === 'twentyq' && isExactTwentyQMatch(rawText, q)) {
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
      trimMessages();
      broadcastSound('pop');
      broadcastState();
      renderChat();

      // Queue for AI Host (1.4s batching to save quota when both players type together!)
      queueForAiHost({ player, text: rawText });
    } else if (action.type === 'REQUEST_HINT' && state.phase === 'playing') {
      if (state.unlockedHints < 3) {
        state.unlockedHints += 1;
        pushSystemMessage(`💡 ${player.name} 解鎖了第 ${state.unlockedHints} 個提示`);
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

    if (state.settings.mode === 'coop' || state.settings.gameType === 'turtle') {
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
  function queueForAiHost(entry) {
    pendingBatch.push(entry);
    state.aiThinking = true;
    broadcastState();
    renderChat();

    const useRealAi = aiConfig.provider !== 'offline' && aiConfig.apiKey.trim().length > 5;
    const delayMs = useRealAi ? 1350 : 350; // Batch real AI calls for 1.35s to save quota!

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
    const useRealAi = aiConfig.provider !== 'offline' && aiConfig.apiKey.trim().length > 5;

    let result = null;
    if (useRealAi) {
      try {
        result = await callAiHostApi(batch, q);
        state.aiCallCount += 1;
      } catch (err) {
        console.warn('AI call failed, falling back to offline host:', err);
        showToast(`AI 連線異常（已自動切換離線主持）：${err.message || '請檢查 Key'}`);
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

  async function callAiHostApi(batch, question) {
    const recentHistory = state.messages
      .filter((m) => m.type === 'guess' || m.type === 'ai')
      .slice(-6)
      .map((m) => (m.type === 'ai' ? `AI:${m.text}` : `${m.senderName}:${m.text}`))
      .join('\n');

    const newInputs = batch.map((b) => `${b.player.name}說：「${b.text}」`).join('；');

    let systemPrompt = '';
    if (state.settings.gameType === 'twentyq') {
      systemPrompt = [
        '你是幽默機智的「20問猜謎」繁體中文主持人。絕對不能直接說出答案字眼！',
        `秘密答案：${question.answer}（分類：${question.category}，特徵：${(question.tags || []).join('、')}）`,
        '根據玩家最新提問/猜測，回傳嚴格 JSON：',
        '{"verdict":"yes|no|partial|irrelevant|close|solved","heat":0到100數字,"reply":"35字內幽默回應並給微妙方向提示"}',
        '只有當玩家明確猜中答案概念時 verdict 才設為 "solved"。',
      ].join('\n');
    } else {
      systemPrompt = [
        '你是懸疑又幽默的「海龜湯」繁體中文主持人。不可直接劇透完整湯底，只回答提問並引導。',
        `湯面：${question.surface}`,
        `湯底真相：${question.truth}`,
        `破案核心：${(question.keyFacts || []).join(' / ')}`,
        '根據玩家提問或推理，回傳嚴格 JSON：',
        '{"verdict":"yes|no|partial|irrelevant|close|solved","heat":0到100真相進度,"reply":"40字內回應(是/不是/很接近並微引導)"}',
        '當玩家已經說出核心真相的主要原因時，將 verdict 設為 "solved" 並給予讚嘆！',
      ].join('\n');
    }

    const userPrompt = `最近對話：\n${recentHistory || '無'}\n\n最新輸入：${newInputs}`;

    if (aiConfig.provider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(aiConfig.model)}:generateContent?key=${encodeURIComponent(aiConfig.apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 160,
            responseMimeType: 'application/json',
          },
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error?.message || `HTTP ${res.status}`);
      }
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      return parseAiJson(text);
    } else {
      // Groq (OpenAI-compatible)
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${aiConfig.apiKey}`,
        },
        body: JSON.stringify({
          model: aiConfig.model,
          temperature: 0.7,
          max_tokens: 160,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error?.message || `HTTP ${res.status}`);
      }
      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content || '';
      return parseAiJson(text);
    }
  }

  function parseAiJson(raw) {
    const cleaned = String(raw || '').replace(/```json|```/gi, '').trim();
    const match = cleaned.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(match ? match[0] : cleaned);
    return {
      verdict: VERDICT_META[parsed.verdict] ? parsed.verdict : 'partial',
      heat: Number(parsed.heat ?? state.heat),
      reply: String(parsed.reply || '嗯哼，繼續問下去！').slice(0, 90),
    };
  }

  async function testAiConnection() {
    if (aiConfig.provider === 'offline') {
      showToast('目前為零額度離線模式，無需測試 API！');
      return;
    }
    if (!aiConfig.apiKey.trim()) {
      showToast('請先貼上 API Key 再測試！');
      return;
    }
    els.testAiBtn.disabled = true;
    els.testAiBtn.textContent = '測試中…';
    try {
      const dummyQ = { answer: '蘋果', category: '水果', tags: ['紅', '甜'] };
      const oldType = state.settings.gameType;
      state.settings.gameType = 'twentyq';
      const r = await callAiHostApi([{ player: { name: '測試' }, text: '是吃的嗎？' }], dummyQ);
      state.settings.gameType = oldType;
      showToast(`✅ 連線成功！AI 回覆：「${r.reply}」`);
    } catch (err) {
      showToast(`❌ 測試失敗：${err.message}`);
    } finally {
      els.testAiBtn.disabled = false;
      els.testAiBtn.textContent = '測試連線';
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
      // Turtle soup offline keyword evaluation
      const kws = question.keywords || [];
      const hits = kws.filter((kw) => norm.includes(normalize(kw)));
      if (hits.length >= 2) {
        return {
          verdict: 'solved',
          heat: 100,
          reply: `太強了！你們抓到了核心關鍵（${hits.join('、')}），成功還原真相！`,
        };
      }
      if (hits.length === 1) {
        return {
          verdict: 'close',
          heat: Math.min(88, state.heat + 28),
          reply: `🔥 關鍵突破！「${hits[0]}」正是解開這碗海龜湯的重要線索，順著這個方向推敲！`,
        };
      }
      return {
        verdict: 'irrelevant',
        heat: Math.min(70, state.heat + 5),
        reply: '這條線索離核心還有一點距離～（建議房主在設定貼上免費 Gemini API Key，海龜湯 AI 互動會超級好玩！）',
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
    if (state.roundIndex >= state.deck.length) {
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

    els.twentyqOptions.classList.toggle('hidden', isTurtle);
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

    els.hudModeBadge.textContent = isTurtle ? '🐢 海龜湯推理' : '🎯 20 問猜謎';
    els.aiModeTag.textContent = state.aiHostLabel;
    els.roundPill.textContent = `第 ${state.roundIndex + 1} / ${state.deck.length} 題`;
    els.qCategory.textContent = q.category;

    if (isTurtle) {
      els.qTitle.textContent = `《${q.title}》`;
      els.qTitle.classList.remove('hidden');
      els.qPrompt.textContent = q.surface;
      els.heatLabel.textContent = '🧩 真相還原進度';
    } else {
      els.qTitle.classList.add('hidden');
      els.qPrompt.textContent = `神秘目標已鎖定！（分類：${q.category}，約 ${q.answer.length} 字）\n快問 AI 問題來縮小範圍吧！`;
      els.heatLabel.textContent = '🌡️ 猜測冷熱度';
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
    state.players.forEach((p) => {
      const card = document.createElement('div');
      card.className = 'hud-player';
      card.innerHTML = `
        <span>${p.avatar}</span>
        <span>${escapeHtml(p.name)}</span>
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
      if (i < state.unlockedHints) {
        chip.className = 'hint-chip unlocked';
        chip.textContent = `💡 提示 ${i + 1}：${q.hints[i] || '無'}`;
      } else {
        chip.className = 'hint-chip locked';
        chip.textContent = `🔒 提示 ${i + 1}（點擊下方「給一個提示」解鎖）`;
      }
    });
    els.requestHintBtn.disabled = state.unlockedHints >= 3 || state.phase !== 'playing';
  }

  function getHeatLabel(heat) {
    if (heat >= 90) return '💥 就在眼前了！';
    if (heat >= 70) return '🔥 超級燙！方向對了';
    if (heat >= 45) return '🌤️ 漸入佳境';
    if (heat >= 25) return '❄️ 還有點遠';
    return '🧊 剛開始探索';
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

    els.roundNextCountdown.textContent = state.roundIndex + 1 >= state.deck.length
      ? `${state.nextRoundIn} 秒後查看結算…`
      : `${state.nextRoundIn} 秒後進入下一題…`;

    if (state.roundWinner) {
      els.roundResultEmoji.textContent = '🎉';
      els.roundResultTitle.textContent = `${state.roundWinner.avatar} ${state.roundWinner.name} 破案答對！（+${state.roundWinner.points}）`;
      if (!lastOverlayShown) {
        launchConfetti();
        lastOverlayShown = true;
      }
    } else if (state.roundSkipped) {
      els.roundResultEmoji.textContent = '🔍';
      els.roundResultTitle.textContent = '揭曉真相！';
    } else {
      els.roundResultEmoji.textContent = '⏰';
      els.roundResultTitle.textContent = '時間到！';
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
            <span class="msg-sender">🤖 AI 主持人</span>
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

    if (state.settings.mode === 'coop' || state.settings.gameType === 'turtle') {
      els.finalTrophy.textContent = state.stats.totalCorrect >= Math.ceil(state.deck.length * 0.6) ? '🏆' : '🌟';
      els.finalHeadline.textContent = '合作推理完成！';
      els.finalSub.textContent = `你們攜手破案 ${state.stats.totalCorrect} / ${state.deck.length} 題・全場僅呼叫 AI ${state.aiCallCount} 次`;
    } else {
      const winners = sorted.filter((p) => p.score === topScore);
      els.finalTrophy.textContent = '🏆';
      els.finalHeadline.textContent = winners.length > 1 ? '平手！勢均力敵！' : `${winners[0].avatar} ${winners[0].name} 獲勝！`;
      els.finalSub.textContent = `最高分：${topScore} 分・全場僅呼叫 AI ${state.aiCallCount} 次`;
    }

    els.finalScoreboard.innerHTML = '';
    sorted.forEach((p, idx) => {
      const row = document.createElement('div');
      row.className = 'final-row' + (idx === 0 && p.score > 0 ? ' winner' : '');
      row.innerHTML = `
        <span>#${idx + 1} ${p.avatar} ${escapeHtml(p.name)}</span>
        <span>${p.score} 分（破案 ${p.correctCount} 題）</span>
      `;
      els.finalScoreboard.appendChild(row);
    });

    els.finalStats.innerHTML = `
      <div class="stat-box">
        <div class="stat-val">${state.stats.totalCorrect}/${state.deck.length}</div>
        <div class="muted small">總破案題數</div>
      </div>
      <div class="stat-box">
        <div class="stat-val">${state.stats.totalGuesses}</div>
        <div class="muted small">總提問次數</div>
      </div>
      <div class="stat-box">
        <div class="stat-val">${state.aiCallCount}</div>
        <div class="muted small">AI 呼叫次數</div>
      </div>
    `;

    launchConfetti();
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

  // ===== Lightweight Confetti =====
  function launchConfetti() {
    const canvas = els.confettiCanvas;
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = ['#6c63ff', '#00d2a0', '#ffb020', '#ff5c7a', '#5ce1e6'];
    const pieces = Array.from({ length: 75 }, () => ({
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * 120,
      w: 6 + Math.random() * 6,
      h: 8 + Math.random() * 8,
      vx: (Math.random() - 0.5) * 4,
      vy: 3 + Math.random() * 4,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.2,
      color: colors[Math.floor(Math.random() * colors.length)],
    }));

    let frame = 0;
    function step() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      pieces.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vRot;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      });
      frame += 1;
      if (frame < 110) {
        requestAnimationFrame(step);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    requestAnimationFrame(step);
  }

  init();
})();
