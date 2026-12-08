(() => {
  'use strict';

  const AVATARS = ['🦊', '🐱', '🐼', '🐸', '🦁', '🐙', '🦄', '🐧'];
  const PEER_PREFIX = 'guess-together-tw-';

  // ===== DOM Elements =====
  const $ = (id) => document.getElementById(id);

  const screens = {
    lobby: $('screen-lobby'),
    waiting: $('screen-waiting'),
    game: $('screen-game'),
    result: $('screen-result'),
  };

  const els = {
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
    modeSelect: $('mode-select'),
    modeDesc: $('mode-desc'),
    categorySelect: $('category-select'),
    roundsSelect: $('rounds-select'),
    timeSelect: $('time-select'),

    hudPlayers: $('hud-players'),
    roundPill: $('round-pill'),
    timerText: $('timer-text'),
    timerBarFill: $('timer-bar-fill'),
    hudModeBadge: $('hud-mode-badge'),
    qCategory: $('q-category'),
    qLength: $('q-length'),
    qPrompt: $('q-prompt'),
    hintChips: [$('hint-0'), $('hint-1'), $('hint-2')],
    roundOverlay: $('round-overlay'),
    roundResultEmoji: $('round-result-emoji'),
    roundResultTitle: $('round-result-title'),
    roundAnswerText: $('round-answer-text'),
    roundNextCountdown: $('round-next-countdown'),
    requestHintBtn: $('request-hint-btn'),
    skipRoundBtn: $('skip-round-btn'),
    chatFeed: $('chat-feed'),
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
  let hostConn = null;        // Guest -> Host connection
  let guestConns = new Map(); // Host -> Map<peerId, DataConnection>
  let isHost = false;
  let myId = '';
  let myAvatar = AVATARS[0];
  let myName = '';
  let roomCode = '';
  let muted = false;
  let audioCtx = null;

  // Host authoritative game state (mirrored to guests)
  let state = createInitialState();
  let timerInterval = null;
  let roundAdvanceTimeout = null;
  let lastRenderedRound = -1;
  let lastOverlayShown = false;

  function createInitialState() {
    return {
      phase: 'lobby', // lobby | waiting | playing | round_end | finished
      settings: {
        mode: 'coop',
        category: 'all',
        rounds: 10,
        timePerRound: 45,
      },
      players: [],
      deck: [],
      roundIndex: 0,
      timeLeft: 45,
      unlockedHints: 0,
      manualHintCount: 0,
      roundWinner: null,
      roundTimedOut: false,
      roundSkipped: false,
      nextRoundIn: 3,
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

    // Settings controls (Host only)
    els.modeSelect.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!isHost) return;
        state.settings.mode = btn.dataset.value;
        broadcastState();
        renderWaitingRoom();
      });
    });

    [els.categorySelect, els.roundsSelect, els.timeSelect].forEach((sel) => {
      sel.addEventListener('change', () => {
        if (!isHost) return;
        state.settings.category = els.categorySelect.value;
        state.settings.rounds = parseInt(els.roundsSelect.value, 10);
        state.settings.timePerRound = parseInt(els.timeSelect.value, 10);
        broadcastState();
        renderWaitingRoom();
      });
    });

    // Game actions
    els.guessForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = els.guessInput.value.trim();
      if (!text) return;
      els.guessInput.value = '';
      sendAction({ type: 'GUESS', text });
    });

    els.requestHintBtn.addEventListener('click', () => {
      sendAction({ type: 'REQUEST_HINT' });
    });

    els.skipRoundBtn.addEventListener('click', () => {
      sendAction({ type: 'VOTE_SKIP' });
    });

    els.playAgainBtn.addEventListener('click', () => {
      if (isHost) {
        hostStartGame();
      } else {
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

  // ===== Profile & Validation =====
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
      const existing = state.players.find((p) => p.id === conn.peer);
      if (!existing) {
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

  // ===== Host Game Logic =====
  function hostStartGame() {
    clearTimers();
    const bank = window.QUESTION_BANK || [];
    const filtered = state.settings.category === 'all'
      ? bank
      : bank.filter((q) => q.category === state.settings.category);

    const pool = shuffleArray([...filtered]);
    const count = Math.min(state.settings.rounds, pool.length);

    state.deck = pool.slice(0, count);
    state.roundIndex = 0;
    state.messages = [];
    state.stats = { totalCorrect: 0, totalGuesses: 0, fastestSeconds: null };
    state.players.forEach((p) => {
      p.score = 0;
      p.correctCount = 0;
    });

    pushSystemMessage('🎮 遊戲開始！準備好一起猜題了嗎？');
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
    state.unlockedHints = 0;
    state.manualHintCount = 0;
    state.roundWinner = null;
    state.roundTimedOut = false;
    state.roundSkipped = false;
    state.skipVotes = [];

    pushSystemMessage(`📌 第 ${state.roundIndex + 1} 題（${q.category}）開始！`);
    broadcastState();
    render();

    timerInterval = setInterval(() => {
      if (state.phase !== 'playing') return;
      state.timeLeft = Math.max(0, state.timeLeft - 1);

      // Auto-unlock progressive hints
      const total = state.settings.timePerRound;
      if (state.timeLeft <= Math.floor(total * 0.72) && state.unlockedHints < 1) {
        state.unlockedHints = 1;
      }
      if (state.timeLeft <= Math.floor(total * 0.42) && state.unlockedHints < 2) {
        state.unlockedHints = 2;
      }
      if (state.timeLeft <= Math.floor(total * 0.18) && state.unlockedHints < 3) {
        state.unlockedHints = 3;
      }

      if (state.timeLeft <= 5 && state.timeLeft > 0) {
        broadcastSound('tick');
      }

      if (state.timeLeft <= 0) {
        endRound({ timedOut: true });
        return;
      }

      broadcastState();
      renderGameHudAndHints();
    }, 1000);
  }

  function handleHostAction(playerId, action) {
    const player = state.players.find((p) => p.id === playerId);
    if (!player) return;

    if (action.type === 'GUESS' && state.phase === 'playing') {
      const rawText = String(action.text || '').trim().slice(0, 40);
      if (!rawText) return;

      state.stats.totalGuesses += 1;
      const q = state.deck[state.roundIndex];
      const match = evaluateGuess(rawText, q);

      if (match === 'exact') {
        const elapsed = state.settings.timePerRound - state.timeLeft;
        if (state.stats.fastestSeconds === null || elapsed < state.stats.fastestSeconds) {
          state.stats.fastestSeconds = elapsed;
        }
        state.stats.totalCorrect += 1;

        const basePoints = 100 + state.timeLeft * 2;
        const penalty = state.manualHintCount * 15;
        const points = Math.max(40, basePoints - penalty);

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
          text: rawText,
          badge: `+${points} 分！`,
        });

        broadcastSound('correct');
        endRound({ winner: { id: player.id, name: player.name, avatar: player.avatar, points } });
      } else if (match === 'close') {
        state.messages.push({
          id: Date.now() + Math.random(),
          type: 'close',
          senderName: player.name,
          senderAvatar: player.avatar,
          text: rawText,
          badge: '🔥 很接近了！',
        });
        broadcastSound('pop');
        broadcastState();
        renderChat();
      } else {
        state.messages.push({
          id: Date.now() + Math.random(),
          type: 'guess',
          senderName: player.name,
          senderAvatar: player.avatar,
          text: rawText,
        });
        broadcastSound('pop');
        broadcastState();
        renderChat();
      }
      trimMessages();
    } else if (action.type === 'REQUEST_HINT' && state.phase === 'playing') {
      if (state.unlockedHints < 3) {
        state.unlockedHints += 1;
        state.manualHintCount += 1;
        pushSystemMessage(`💡 ${player.name} 開啟了第 ${state.unlockedHints} 個提示`);
        broadcastState();
        render();
      }
    } else if (action.type === 'VOTE_SKIP' && state.phase === 'playing') {
      if (!state.skipVotes.includes(player.id)) {
        state.skipVotes.push(player.id);
        pushSystemMessage(`⏭️ ${player.name} 投票跳過這題 (${state.skipVotes.length}/${state.players.length})`);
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

  function endRound({ winner = null, timedOut = false, skipped = false }) {
    clearTimers();
    state.phase = 'round_end';
    state.roundWinner = winner;
    state.roundTimedOut = timedOut;
    state.roundSkipped = skipped;
    state.nextRoundIn = 3;

    if (timedOut || skipped) {
      broadcastSound('buzzer');
    }

    broadcastState();
    render();

    timerInterval = setInterval(() => {
      state.nextRoundIn -= 1;
      if (state.nextRoundIn <= 0) {
        clearTimers();
        state.roundIndex += 1;
        if (state.roundIndex >= state.deck.length) {
          finishGame();
        } else {
          startRound();
        }
      } else {
        broadcastState();
        renderRoundOverlay();
      }
    }, 1000);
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
    if (roundAdvanceTimeout) {
      clearTimeout(roundAdvanceTimeout);
      roundAdvanceTimeout = null;
    }
  }

  function pushSystemMessage(text) {
    state.messages.push({
      id: Date.now() + Math.random(),
      type: 'system',
      text,
    });
    trimMessages();
  }

  function trimMessages() {
    if (state.messages.length > 60) {
      state.messages = state.messages.slice(-60);
    }
  }

  // ===== Answer Matching =====
  function normalize(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/[\s。，、！？.,!?\-_'"「」『』()（）]/g, '');
  }

  function evaluateGuess(guess, question) {
    const g = normalize(guess);
    if (!g) return 'miss';

    const candidates = [question.answer, ...(question.aliases || [])].map(normalize).filter(Boolean);
    if (candidates.includes(g)) return 'exact';

    // Close match check
    if (g.length >= 2) {
      for (const c of candidates) {
        if (c.includes(g) || g.includes(c)) return 'close';
        const common = [...g].filter((ch) => c.includes(ch)).length;
        if (common >= Math.ceil(c.length * 0.6) && Math.abs(g.length - c.length) <= 2) {
          return 'close';
        }
      }
    }
    return 'miss';
  }

  // ===== Rendering =====
  function render() {
    Object.values(screens).forEach((s) => s.classList.remove('active'));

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
      ? '等待朋友輸入代碼加入中…（房主也可先按「開始遊戲」單人熱身！）'
      : '兩位玩家都已連線！房主可以隨時開始遊戲 🎉';

    els.startGameBtn.classList.toggle('hidden', !isHost);
    els.settingsLockNote.textContent = isHost ? '' : '（僅房主可調整）';

    els.modeSelect.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.value === state.settings.mode);
      btn.disabled = !isHost;
    });

    els.modeDesc.textContent = state.settings.mode === 'coop'
      ? '兩人一起集思廣益，在時間內猜對即可共同得分！'
      : '兩人同場競速搶答，先猜對的人獨得該題分數！';

    els.categorySelect.value = state.settings.category;
    els.roundsSelect.value = String(state.settings.rounds);
    els.timeSelect.value = String(state.settings.timePerRound);

    els.categorySelect.disabled = !isHost;
    els.roundsSelect.disabled = !isHost;
    els.timeSelect.disabled = !isHost;
  }

  function renderGameScreen() {
    const q = state.deck[state.roundIndex];
    if (!q) return;

    if (lastRenderedRound !== state.roundIndex) {
      lastRenderedRound = state.roundIndex;
      lastOverlayShown = false;
      els.guessInput.focus();
    }

    els.hudModeBadge.textContent = state.settings.mode === 'coop' ? '🤝 合作模式' : '🏆 競速模式';
    els.roundPill.textContent = `第 ${state.roundIndex + 1} / ${state.deck.length} 題`;
    els.qCategory.textContent = q.category;
    els.qLength.textContent = `答案長度：約 ${q.answer.length} 字`;
    els.qPrompt.textContent = q.prompt;

    renderGameHudAndHints();
    renderRoundOverlay();
    renderChat();
  }

  function renderGameHudAndHints() {
    // Players HUD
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

    // Timer
    els.timerText.textContent = state.timeLeft;
    const pct = Math.max(0, Math.min(100, (state.timeLeft / state.settings.timePerRound) * 100));
    els.timerBarFill.style.width = `${pct}%`;
    const isUrgent = state.timeLeft <= 8;
    els.timerText.classList.toggle('urgent', isUrgent);
    els.timerBarFill.classList.toggle('urgent', isUrgent);

    // Hints
    const q = state.deck[state.roundIndex];
    if (!q) return;
    const total = state.settings.timePerRound;
    const unlockTimes = [
      Math.floor(total * 0.72),
      Math.floor(total * 0.42),
      Math.floor(total * 0.18),
    ];

    els.hintChips.forEach((chip, i) => {
      if (i < state.unlockedHints) {
        chip.className = 'hint-chip unlocked';
        chip.textContent = `💡 提示 ${i + 1}：${q.hints[i] || '無'}`;
      } else {
        chip.className = 'hint-chip locked';
        chip.textContent = `🔒 提示 ${i + 1}（倒數 ${unlockTimes[i]} 秒解鎖）`;
      }
    });

    els.requestHintBtn.disabled = state.unlockedHints >= 3 || state.phase !== 'playing';
  }

  function renderRoundOverlay() {
    const q = state.deck[state.roundIndex];
    if (!q || state.phase !== 'round_end') {
      els.roundOverlay.classList.add('hidden');
      lastOverlayShown = false;
      return;
    }

    els.roundOverlay.classList.remove('hidden');
    els.roundAnswerText.textContent = q.answer;
    els.roundNextCountdown.textContent = state.roundIndex + 1 >= state.deck.length
      ? `${state.nextRoundIn} 秒後查看結算…`
      : `${state.nextRoundIn} 秒後進入下一題…`;

    if (state.roundWinner) {
      els.roundResultEmoji.textContent = '🎉';
      els.roundResultTitle.textContent = `${state.roundWinner.avatar} ${state.roundWinner.name} 答對了！（+${state.roundWinner.points}）`;
      if (!lastOverlayShown) {
        launchConfetti();
        lastOverlayShown = true;
      }
    } else if (state.roundSkipped) {
      els.roundResultEmoji.textContent = '⏭️';
      els.roundResultTitle.textContent = '已跳過這題';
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
      } else {
        div.className = `msg ${m.type === 'correct' ? 'msg-correct' : m.type === 'close' ? 'msg-close' : ''}`;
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
    els.chatFeed.scrollTop = els.chatFeed.scrollHeight;
  }

  function renderResultScreen() {
    const sorted = [...state.players].sort((a, b) => b.score - a.score);
    const topScore = sorted[0]?.score || 0;

    if (state.settings.mode === 'coop') {
      els.finalTrophy.textContent = state.stats.totalCorrect >= Math.ceil(state.deck.length * 0.7) ? '🏆' : '🌟';
      els.finalHeadline.textContent = '合作闖關完成！';
      els.finalSub.textContent = `你們攜手答對了 ${state.stats.totalCorrect} / ${state.deck.length} 題`;
    } else {
      const winners = sorted.filter((p) => p.score === topScore);
      els.finalTrophy.textContent = '🏆';
      els.finalHeadline.textContent = winners.length > 1
        ? '平手！勢均力敵！'
        : `${winners[0].avatar} ${winners[0].name} 獲勝！`;
      els.finalSub.textContent = `最高分：${topScore} 分`;
    }

    els.finalScoreboard.innerHTML = '';
    sorted.forEach((p, idx) => {
      const row = document.createElement('div');
      row.className = 'final-row' + (idx === 0 && p.score > 0 ? ' winner' : '');
      row.innerHTML = `
        <span>#${idx + 1} ${p.avatar} ${escapeHtml(p.name)}</span>
        <span>${p.score} 分（答對 ${p.correctCount} 題）</span>
      `;
      els.finalScoreboard.appendChild(row);
    });

    const fastest = state.stats.fastestSeconds !== null ? `${state.stats.fastestSeconds} 秒` : '—';
    els.finalStats.innerHTML = `
      <div class="stat-box">
        <div class="stat-val">${state.stats.totalCorrect}/${state.deck.length}</div>
        <div class="muted small">總答對題數</div>
      </div>
      <div class="stat-box">
        <div class="stat-val">${fastest}</div>
        <div class="muted small">最快秒殺</div>
      </div>
      <div class="stat-box">
        <div class="stat-val">${state.stats.totalGuesses}</div>
        <div class="muted small">總猜測次數</div>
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
    showToast._t = setTimeout(() => els.toast.classList.add('hidden'), 2600);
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
        gain.gain.setValueAtTime(0.08, now);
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
