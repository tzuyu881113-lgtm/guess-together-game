(() => {
  'use strict';

  const AVATARS = ['PM', 'RD', 'QA', 'UX', 'OP', 'BD'];
  const PEER_PREFIX = 'guess-together-tw-';

  const QUICK_CHIPS = {
    twentyq: ['是吃的嗎？', '是活的嗎？', '比手機大嗎？', '跟台灣有關嗎？', '是人造的嗎？', '是甜的嗎？'],
    turtle: ['跟意外有關嗎？', '有第三人在場嗎？', '跟主角職業有關嗎？', '跟某個物品有關嗎？', '主角是人類嗎？'],
  };

  const VERDICT_META = {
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
    categoryWrap: $('category-wrap'),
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

  let peer = null;
  let hostConn = null;
  let guestConns = new Map();
  let isHost = false;
  let myId = '';
  let myAvatar = AVATARS[0];
  let myName = '';
  let roomCode = '';
  let muted = true;
  let audioCtx = null;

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

  let pendingBatch = [];
  let batchTimer = null;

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
        rounds: 5,
        timePerRound: 120,
      },
      aiHostLabel: '離線規則引擎（0 用量）',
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

  function init() {
    renderAvatarPicker();
    restoreProfile();
    restoreAiConfigUI();
    checkUrlRoom();
    bindEvents();
    setConnectionStatus('idle', '離線');
  }

  function renderAvatarPicker() {
    els.avatarPicker.innerHTML = '';
    AVATARS.forEach((code, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'avatar-opt' + (idx === 0 ? ' selected' : '');
      btn.textContent = code;
      btn.setAttribute('aria-label', `代號 ${code}`);
      btn.addEventListener('click', () => {
        myAvatar = code;
        localStorage.setItem('gt_avatar', code);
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
        <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite（極速省額度）</option>
        <option value="gemini-3.5-flash">gemini-3.5-flash（標準）</option>
      `;
      if (!aiConfig.model.startsWith('gemini-3.5')) aiConfig.model = 'gemini-3.5-flash-lite';
    } else if (p === 'groq') {
      els.aiModelSelect.innerHTML = `
        <option value="llama-3.1-8b-instant">llama-3.1-8b-instant（免費極速）</option>
        <option value="llama-3.3-70b-versatile">llama-3.3-70b-versatile（標準）</option>
      `;
      if (!aiConfig.model.startsWith('llama')) aiConfig.model = 'llama-3.1-8b-instant';
    }
    els.aiModelSelect.value = aiConfig.model;
  }

  function updateAiHostLabel() {
    if (aiConfig.provider === 'offline' || !aiConfig.apiKey.trim()) {
      state.aiHostLabel = '離線規則引擎（0 用量）';
    } else {
      state.aiHostLabel = `Copilot (${aiConfig.model})`;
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
    const bossOverlay = $('boss-overlay');
    const toggleBoss = () => bossOverlay && bossOverlay.classList.toggle('hidden');
    if ($('boss-btn')) $('boss-btn').addEventListener('click', toggleBoss);
    if ($('boss-close-btn')) $('boss-close-btn').addEventListener('click', toggleBoss);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') toggleBoss();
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

    els.copyCodeBtn.addEventListener('click', () => copyText(roomCode, '已複製空間 ID'));
    els.copyLinkBtn.addEventListener('click', () => {
      const url = new URL(window.location.href);
      url.searchParams.set('room', roomCode);
      copyText(url.toString(), '已複製協作連結');
    });

    els.leaveRoomBtn.addEventListener('click', leaveRoom);
    els.startGameBtn.addEventListener('click', () => {
      if (isHost) hostStartGame();
    });

    els.gametypeSelect.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!isHost) return;
        state.settings.gameType = btn.dataset.value;
        if (state.settings.gameType === 'turtle' && state.settings.timePerRound === 90) {
          state.settings.timePerRound = 180;
        }
        updateAiHostLabel();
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
        showToast('已通知主持端開啟新批次');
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

  function getValidatedName() {
    const raw = els.nicknameInput.value.trim();
    const name = raw || `成員${Math.floor(100 + Math.random() * 899)}`;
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

  function handleCreateRoom() {
    if (typeof Peer === 'undefined') {
      showLobbyError('無法載入即時連線模組，請確認網路連線後重新整理頁面。');
      return;
    }
    showLobbyError('');
    myName = getValidatedName();
    isHost = true;
    roomCode = String(Math.floor(100000 + Math.random() * 900000));

    setConnectionStatus('wait', '建立空間中…');
    els.createRoomBtn.disabled = true;

    cleanupPeer();
    peer = new Peer(PEER_PREFIX + roomCode, { debug: 1 });

    peer.on('open', (id) => {
      myId = id;
      els.createRoomBtn.disabled = false;
      setConnectionStatus('ok', `已連線・${roomCode}`);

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
      setConnectionStatus('err', '連線異常');
      showLobbyError(`建立空間失敗：${err.type || err.message}`);
    });
  }

  function handleJoinRoom() {
    if (typeof Peer === 'undefined') {
      showLobbyError('無法載入即時連線模組，請確認網路連線後重新整理頁面。');
      return;
    }
    const code = els.roomCodeInput.value.trim().replace(/[^a-zA-Z0-9]/g, '');
    if (!code) {
      showLobbyError('請輸入 6 位數空間 ID');
      return;
    }

    showLobbyError('');
    myName = getValidatedName();
    isHost = false;
    roomCode = code;

    setConnectionStatus('wait', '連線中…');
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
          showLobbyError('找不到該空間或主持端已離線，請確認空間 ID。');
        }
      }, 9000);

      conn.on('open', () => {
        clearTimeout(connectTimeout);
        els.joinRoomBtn.disabled = false;
        setConnectionStatus('ok', `已連線・${roomCode}`);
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
        setConnectionStatus('err', '連線中斷');
        showToast('與主持端失去連線');
        leaveRoom();
      });

      conn.on('error', () => {
        clearTimeout(connectTimeout);
        els.joinRoomBtn.disabled = false;
        setConnectionStatus('err', '連線失敗');
        showLobbyError('連線失敗，請檢查空間 ID 或網路狀態。');
      });
    });

    peer.on('error', (err) => {
      els.joinRoomBtn.disabled = false;
      setConnectionStatus('err', '連線異常');
      showLobbyError(`無法加入空間：${err.type === 'peer-unavailable' ? '找不到此空間 ID' : err.message}`);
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
    setConnectionStatus('idle', '離線');
    render();
  }

  function handleGuestDisconnect(peerId) {
    guestConns.delete(peerId);
    const leaving = state.players.find((p) => p.id === peerId);
    if (!leaving) return;
    state.players = state.players.filter((p) => p.id !== peerId);
    pushSystemMessage(`[${leaving.avatar}] ${leaving.name} 已離線`);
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
          name: String(data.name || '協作者').slice(0, 14),
          avatar: data.avatar || 'RD',
          score: 0,
          isHost: false,
          correctCount: 0,
        });
      }
      pushSystemMessage(`[${data.avatar || 'RD'}] ${data.name || '協作者'} 已加入討論空間`);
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

    pushSystemMessage(`已啟動討論批次・助理引擎：${state.aiHostLabel}`);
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
      pushAiMessage('partial', `Ticket #${state.roundIndex + 1} 已建檔，目標保密中。請開始提問或直接提交結論。`);
    } else {
      pushAiMessage('partial', `RCA 工單《${q.title}》已建立，請檢閱左側摘要並提出是非問題，猜出關鍵答案即自動公布完整真相。`);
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

      if (state.settings.gameType === 'twentyq' && isExactTwentyQMatch(rawText, q)) {
        awardWin(player, rawText, '完全命中目標規格，本工單已標記為結案。');
        return;
      }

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
        pushSystemMessage(`${player.name} 提議結案看結論 (${state.skipVotes.length}/${state.players.length})`);
      }
      if (state.skipVotes.length >= state.players.length) {
        endRound({ skipped: true });
      } else {
        broadcastState();
        render();
      }
    } else if (action.type === 'REQUEST_REMATCH' && state.phase === 'finished') {
      pushSystemMessage(`${player.name} 請求開啟新批次`);
      broadcastState();
      showToast(`${player.name} 請求開啟新批次`);
    }
  }

  function awardWin(player, guessText, aiPraise) {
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
      badge: `+${points} pt`,
    });
    if (aiPraise) pushAiMessage('solved', aiPraise);
    trimMessages();

    broadcastSound('correct');
    endRound({ winner: { id: player.id, name: player.name, avatar: player.avatar, points } });
  }

  function queueForAiHost(entry) {
    pendingBatch.push(entry);
    state.aiThinking = true;
    broadcastState();
    renderChat();

    const useRealAi = aiConfig.provider !== 'offline' && aiConfig.apiKey.trim().length > 5;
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
    const useRealAi = aiConfig.provider !== 'offline' && aiConfig.apiKey.trim().length > 5;

    let result = null;
    if (useRealAi) {
      try {
        result = await callAiHostApi(batch, q);
        state.aiCallCount += 1;
      } catch (err) {
        console.warn('AI call failed, falling back to offline host:', err);
        showToast(`API 異常（已切換離線引擎）：${err.message || '請檢查 Key'}`);
      }
    }

    if (!result) {
      result = evaluateOfflineHost(batch, q);
    }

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
      awardWin(solver, batch[batch.length - 1].text, result.reply || '命中核心答案，自動公布完整真相！');
      return;
    }

    pushAiMessage(result.verdict || 'partial', result.reply || '請繼續釐清條件。');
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
        '你是「20問猜謎」繁體中文主持人。嚴格遵守：絕對不可說出答案字眼，也「禁止」主動補充任何玩家沒問到的額外線索、分類、字數或提示！',
        `秘密答案：${question.answer}（分類：${question.category}，特徵：${(question.tags || []).join('、')}）`,
        '你只能針對玩家問的條件簡短回答是／不是／部分是／無關，最多20字，不要主動給提示。',
        '回傳嚴格 JSON：{"check":"內部核對(15字)","verdict":"yes|no|partial|irrelevant|close|solved","heat":0到100數字,"reply":"20字內極簡回覆，不額外洩漏線索"}',
        '只有當玩家明確猜中答案時 verdict 才設為 "solved"。',
      ].join('\n');
    } else {
      systemPrompt = [
        '你是邏輯極度嚴謹的「海龜湯」繁體中文裁判。你必須嚴格以【湯底真相】作為唯一事實基準，絕不可腦補湯底沒寫的劇情，也禁止主動劇透玩家沒問到的線索！',
        `【湯面】：${question.surface}`,
        `【湯底真相】：${question.truth}`,
        `【破案核心要素】：${(question.keyFacts || []).join('；')}`,
        '【裁判規則】：',
        '1. 先在 check 欄位核對玩家提問與【湯底真相】的邏輯關係。',
        '2. 符合湯底或邏輯必然成立 -> verdict="yes"；與湯底矛盾 -> verdict="no"；湯底未提及且不影響破案 -> verdict="irrelevant"。',
        '3. 若玩家一次問多件事且有對有錯 -> verdict="partial"，reply 簡短指出哪部分符合、哪部分不符（不劇透）。',
        '4. 若玩家還沒說出關鍵字但方向已經非常接近 -> verdict="close"。',
        '5. 【自動公布規則】只要玩家猜出【破案核心要素】的關鍵答案（即使只打出簡短詞語或一句話，完全不需要寫出完整前後脈絡！），就立刻設 verdict="solved"，讓系統自動公布完整湯底！',
        '6. reply 限 25 字內、語氣冷靜精準，不可主動給未問到的提示。',
        '回傳嚴格 JSON：{"check":"內部邏輯比對(25字內)","verdict":"yes|no|partial|irrelevant|close|solved","heat":0到100真相進度,"reply":"25字內精準裁判回覆"}',
      ].join('\n');
    }

    const userPrompt = `最近對話：\n${recentHistory || '無'}\n\n最新輸入：${newInputs}`;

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
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${aiConfig.apiKey}`,
        },
        body: JSON.stringify({
          model: aiConfig.model,
          temperature: state.settings.gameType === 'turtle' ? 0.2 : 0.4,
          max_tokens: 260,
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
      reply: String(parsed.reply || '收到。').slice(0, 60),
    };
  }

  async function testAiConnection() {
    if (aiConfig.provider === 'offline') {
      showToast('目前為離線規則引擎，無需測試 API');
      return;
    }
    if (!aiConfig.apiKey.trim()) {
      showToast('請先輸入 API Key');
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
      showToast(`連線成功・回覆：「${r.reply}」`);
    } catch (err) {
      showToast(`測試失敗：${err.message}`);
    } finally {
      els.testAiBtn.disabled = false;
      els.testAiBtn.textContent = '測試連線';
    }
  }

  function evaluateOfflineHost(batch, question) {
    const combined = batch.map((b) => b.text).join(' ');
    const norm = normalize(combined);

    if (state.settings.gameType === 'twentyq') {
      const t = question.traits || {};
      const checks = [
        { re: /吃|食物|料理|美食|喝|飲料/, val: t.edible || t.drink, yes: '是。', no: '不是。' },
        { re: /飲料|喝/, val: t.drink, yes: '是。', no: '不是。' },
        { re: /活|動物|生物|會動/, val: t.alive, yes: '是。', no: '不是。' },
        { re: /甜/, val: t.sweet, yes: '是。', no: '不是。' },
        { re: /台灣|夜市/, val: t.taiwan, yes: '是。', no: '不是。' },
        { re: /大|比手機大/, val: t.big, yes: '是。', no: '不是。' },
        { re: /人造|發明|買/, val: t.humanMade, yes: '是。', no: '不是。' },
      ];

      for (const c of checks) {
        if (c.re.test(combined)) {
          const bump = c.val ? 14 : 6;
          return { verdict: c.val ? 'yes' : 'no', heat: Math.min(88, state.heat + bump), reply: c.val ? c.yes : c.no };
        }
      }

      const hits = (question.tags || []).filter((tag) => norm.includes(normalize(tag)));
      if (hits.length > 0) {
        return { verdict: 'close', heat: Math.min(92, state.heat + 18), reply: '方向接近。' };
      }

      const ans = normalize(question.answer);
      const common = [...norm].filter((ch) => ans.includes(ch)).length;
      if (common >= 1 && norm.length <= 8) {
        return { verdict: 'close', heat: Math.min(95, state.heat + 20), reply: '非常接近。' };
      }

      return { verdict: 'no', heat: Math.min(80, state.heat + 3), reply: '不符合。' };
    } else {
      const kws = question.keywords || [];
      const hits = kws.filter((kw) => norm.includes(normalize(kw)));
      if (hits.length >= 1) {
        return {
          verdict: 'solved',
          heat: 100,
          reply: `命中關鍵答案（${hits[0]}），自動公布完整真相！`,
        };
      }
      return { verdict: 'irrelevant', heat: Math.min(70, state.heat + 4), reply: '非關鍵條件。' };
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

  function render() {
    Object.values(screens).forEach((s) => s.classList.remove('active'));

    els.aiUsagePill.classList.toggle('hidden', state.phase === 'lobby' || state.phase === 'waiting');
    els.aiUsageText.textContent = `API 呼叫：${state.aiCallCount} 次`;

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
          <span class="player-avatar">${escapeHtml(p.avatar)}</span>
          <span>${escapeHtml(p.name)}${p.id === myId ? '（你）' : ''}</span>
        </div>
        <span class="badge ${p.isHost ? 'badge-primary' : 'badge-accent'}">${p.isHost ? '主持端' : '已連線'}</span>
      `;
      els.playersList.appendChild(row);
    });

    els.waitingHint.textContent = state.players.length < 2
      ? '等待協作者輸入空間 ID 連線中…（主持端也可先啟動單人測試）'
      : '所有成員皆已連線，主持端可隨時啟動討論。';

    els.startGameBtn.classList.toggle('hidden', !isHost);
    els.settingsLockNote.textContent = isHost ? '' : '（僅主持端可調整）';

    els.gametypeSelect.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.value === state.settings.gameType);
      btn.disabled = !isHost;
    });

    const isTurtle = state.settings.gameType === 'turtle';
    els.gametypeDesc.textContent = isTurtle
      ? '系統提供事件摘要，雙方透過是非題釐清脈絡，猜出關鍵答案即自動公布完整真相（海龜湯模式）。'
      : '系統鎖定目標規格（不公開主題），雙方透過提問逐步收斂條件（20 問模式）。';

    if (els.categoryWrap) els.categoryWrap.classList.toggle('hidden', isTurtle);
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
      els.guestAiBadge.textContent = `目前空間助理引擎：${state.aiHostLabel}`;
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
        ? '輸入是非題或直接輸入關鍵答案（命中即自動公布真相）…'
        : '輸入提問（如：是吃的嗎？）或直接提交結論…';
      els.guessInput.focus();
    }

    els.hudModeBadge.textContent = isTurtle ? '根因分析 (RCA)' : '規格推導 (20Q)';
    if (els.endGameBtn) els.endGameBtn.classList.toggle('hidden', !isHost);
    els.aiModeTag.textContent = state.aiHostLabel;
    els.roundPill.textContent = state.settings.rounds === 0
      ? `Ticket #${state.roundIndex + 1} (無限)`
      : `Ticket #${state.roundIndex + 1} / ${state.deck.length}`;
    els.qCategory.textContent = isTurtle ? '異常案件' : '機密目標';

    if (isTurtle) {
      els.qTitle.textContent = `[工單] ${q.title}`;
      els.qTitle.classList.remove('hidden');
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
      els.timerText.textContent = `${state.timeLeft}s`;
      const pct = Math.max(0, Math.min(100, (state.timeLeft / state.settings.timePerRound) * 100));
      els.timerBarFill.style.width = `${pct}%`;
      const isUrgent = state.timeLeft <= 10;
      els.timerText.classList.toggle('urgent', isUrgent);
      els.timerBarFill.classList.toggle('urgent', isUrgent);
    } else {
      els.timerText.textContent = '∞';
      els.timerBarFill.style.width = '100%';
      els.timerText.classList.remove('urgent');
      els.timerBarFill.classList.remove('urgent');
    }

    els.qMeta.textContent = `討論則數：${state.askCount}`;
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
            <span class="msg-sender">[${escapeHtml(m.senderAvatar || '')}] ${escapeHtml(m.senderName || '')}</span>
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
        osc.type = 'sine';
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(659.25, now + 0.08);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        osc.start(now);
        osc.stop(now + 0.25);
      } else if (kind === 'pop') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(420, now);
        gain.gain.setValueAtTime(0.04, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        osc.start(now);
        osc.stop(now + 0.05);
      }
    } catch (_) {}
  }

  function launchConfetti() {}

  init();
})();
