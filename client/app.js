// ==================== Configuration ====================
const WS_URL = `ws://${window.location.hostname}:3000`;

// ==================== State ====================
let ws = null;
let playerId = null;
let roomId = null;
let roomState = null;
let isHost = false;

// ==================== Audio System ====================
let audioCtx = null;
let bgmOscillators = [];
let bgmGain = null;
let masterGain = null;
let isBgmPlaying = false;
let soundEnabled = true;
let bgmVolume = 0.3;
let sfxVolume = 0.5;
let currentBgmType = null;

function initAudio() {
    if (audioCtx) return;
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioCtx.createGain();
    masterGain.connect(audioCtx.destination);
}

function getSfxGain() {
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(sfxVolume, audioCtx.currentTime);
    gain.connect(masterGain);
    return gain;
}

// サイバーパンクなシンセサウンドを生成
function playSound(type) {
    if (!soundEnabled) return;
    initAudio();

    switch (type) {
        case 'click':
            playSynthClick();
            break;
        case 'hit':
            playSynthHit();
            break;
        case 'miss':
            playSynthMiss();
            break;
        case 'eliminate':
            playSynthEliminate();
            break;
        case 'victory':
            playSynthVictory();
            break;
        case 'start':
            playSynthStart();
            break;
        case 'turn':
            playSynthTurn();
            break;
        case 'reveal':
            playSynthReveal();
            break;
    }
}

// ボタンクリック - 短いデジタルビープ
function playSynthClick() {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(800, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1200, audioCtx.currentTime + 0.05);

    gain.gain.setValueAtTime(0.1 * sfxVolume, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);

    osc.connect(gain);
    gain.connect(masterGain);

    osc.start();
    osc.stop(audioCtx.currentTime + 0.1);
}

// ヒット音 - 上昇するシンセアルペジオ
function playSynthHit() {
    const notes = [523, 659, 784, 1047]; // C5, E5, G5, C6

    notes.forEach((freq, i) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime + i * 0.08);

        gain.gain.setValueAtTime(0, audioCtx.currentTime + i * 0.08);
        gain.gain.linearRampToValueAtTime(0.15 * sfxVolume, audioCtx.currentTime + i * 0.08 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + i * 0.08 + 0.2);

        // ディストーション風のエフェクト
        const filter = audioCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(2000, audioCtx.currentTime);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(masterGain);

        osc.start(audioCtx.currentTime + i * 0.08);
        osc.stop(audioCtx.currentTime + i * 0.08 + 0.3);
    });
}

// ミス音 - 下降する低音ブザー
function playSynthMiss() {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(300, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(100, audioCtx.currentTime + 0.3);

    gain.gain.setValueAtTime(0.15 * sfxVolume, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);

    osc.connect(gain);
    gain.connect(masterGain);

    osc.start();
    osc.stop(audioCtx.currentTime + 0.3);
}

// 脱落音 - ドラマチックな下降音
function playSynthEliminate() {
    const notes = [880, 659, 440, 220]; // A5, E5, A4, A3

    notes.forEach((freq, i) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime + i * 0.15);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.5, audioCtx.currentTime + i * 0.15 + 0.15);

        gain.gain.setValueAtTime(0.2 * sfxVolume, audioCtx.currentTime + i * 0.15);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + i * 0.15 + 0.3);

        osc.connect(gain);
        gain.connect(masterGain);

        osc.start(audioCtx.currentTime + i * 0.15);
        osc.stop(audioCtx.currentTime + i * 0.15 + 0.4);
    });
}

// 勝利音 - ファンファーレ風
function playSynthVictory() {
    const melody = [
        { freq: 523, time: 0 },     // C5
        { freq: 659, time: 0.15 },  // E5
        { freq: 784, time: 0.3 },   // G5
        { freq: 1047, time: 0.45 }, // C6
        { freq: 1047, time: 0.7 },  // C6 (repeat)
        { freq: 784, time: 0.85 },  // G5
        { freq: 1047, time: 1.0 },  // C6
    ];

    melody.forEach(note => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();

        osc.type = 'square';
        osc.frequency.setValueAtTime(note.freq, audioCtx.currentTime + note.time);

        gain.gain.setValueAtTime(0.15 * sfxVolume, audioCtx.currentTime + note.time);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + note.time + 0.2);

        const filter = audioCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(3000, audioCtx.currentTime);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(masterGain);

        osc.start(audioCtx.currentTime + note.time);
        osc.stop(audioCtx.currentTime + note.time + 0.25);
    });
}

// ゲームスタート音
function playSynthStart() {
    const osc1 = audioCtx.createOscillator();
    const osc2 = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'square';

    osc1.frequency.setValueAtTime(200, audioCtx.currentTime);
    osc1.frequency.exponentialRampToValueAtTime(800, audioCtx.currentTime + 0.5);

    osc2.frequency.setValueAtTime(400, audioCtx.currentTime);
    osc2.frequency.exponentialRampToValueAtTime(1600, audioCtx.currentTime + 0.5);

    gain.gain.setValueAtTime(0.15 * sfxVolume, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.6);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(masterGain);

    osc1.start();
    osc2.start();
    osc1.stop(audioCtx.currentTime + 0.6);
    osc2.stop(audioCtx.currentTime + 0.6);
}

// 自分のターン通知音
function playSynthTurn() {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, audioCtx.currentTime);
    osc.frequency.setValueAtTime(1100, audioCtx.currentTime + 0.1);
    osc.frequency.setValueAtTime(880, audioCtx.currentTime + 0.2);

    gain.gain.setValueAtTime(0.12 * sfxVolume, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);

    osc.connect(gain);
    gain.connect(masterGain);

    osc.start();
    osc.stop(audioCtx.currentTime + 0.3);
}

// 文字開示音 - サイバーパンクなグリッチ音
function playSynthReveal() {
    const osc1 = audioCtx.createOscillator();
    const osc2 = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc1.type = 'square';
    osc2.type = 'sawtooth';

    osc1.frequency.setValueAtTime(1200, audioCtx.currentTime);
    osc1.frequency.exponentialRampToValueAtTime(600, audioCtx.currentTime + 0.1);

    osc2.frequency.setValueAtTime(150, audioCtx.currentTime);
    osc2.frequency.exponentialRampToValueAtTime(300, audioCtx.currentTime + 0.1);

    gain.gain.setValueAtTime(0.12 * sfxVolume, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.15);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(masterGain);

    osc1.start();
    osc2.start();
    osc1.stop(audioCtx.currentTime + 0.15);
    osc2.stop(audioCtx.currentTime + 0.15);
}

// ロビーBGM - 明るいサイバーパンクメロディ
let bgmIntervalId = null;
let bgmNoteIndex = 0;

function startLobbyBGM() {
    if (!soundEnabled) return;
    if (isBgmPlaying && currentBgmType === 'lobby') return;
    stopBGM();
    initAudio();

    isBgmPlaying = true;
    currentBgmType = 'lobby';
    bgmGain = audioCtx.createGain();
    bgmGain.gain.setValueAtTime(0.12 * bgmVolume, audioCtx.currentTime);
    bgmGain.connect(masterGain);

    // アルペジオメロディ（Cメジャー進行）
    const melody = [
        { note: 523.25, dur: 0.2 }, // C5
        { note: 659.25, dur: 0.2 }, // E5
        { note: 783.99, dur: 0.2 }, // G5
        { note: 659.25, dur: 0.2 }, // E5
        { note: 523.25, dur: 0.2 }, // C5
        { note: 392.00, dur: 0.2 }, // G4
        { note: 440.00, dur: 0.2 }, // A4
        { note: 493.88, dur: 0.2 }, // B4
    ];

    bgmNoteIndex = 0;

    function playNextNote() {
        if (!isBgmPlaying || currentBgmType !== 'lobby' || !audioCtx) return;

        const { note, dur } = melody[bgmNoteIndex % melody.length];

        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(note, audioCtx.currentTime);

        gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + dur * 0.9);

        osc.connect(gain);
        gain.connect(bgmGain);

        osc.start();
        osc.stop(audioCtx.currentTime + dur);

        bgmNoteIndex++;
    }

    playNextNote();
    bgmIntervalId = setInterval(playNextNote, 250);

    // 低音ベース
    const bassNotes = [130.81, 130.81, 164.81, 196.00]; // C3, C3, E3, G3
    let bassIndex = 0;

    function playBass() {
        if (!isBgmPlaying || currentBgmType !== 'lobby' || !audioCtx) return;

        const freq = bassNotes[bassIndex % bassNotes.length];
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime);

        gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.4);

        osc.connect(gain);
        gain.connect(bgmGain);

        osc.start();
        osc.stop(audioCtx.currentTime + 0.5);

        bassIndex++;
    }

    playBass();
    const bassIntervalId = setInterval(playBass, 500);
    bgmOscillators.push({ stop: () => clearInterval(bassIntervalId) });
}

// バトルBGM - 緊張感のあるサイバーパンクメロディ
function startBattleBGM() {
    if (!soundEnabled) return;
    if (isBgmPlaying && currentBgmType === 'battle') return;
    stopBGM();
    initAudio();

    isBgmPlaying = true;
    currentBgmType = 'battle';
    bgmGain = audioCtx.createGain();
    bgmGain.gain.setValueAtTime(0.10 * bgmVolume, audioCtx.currentTime);
    bgmGain.connect(masterGain);

    // マイナー調のアルペジオ
    const melody = [
        { note: 440.00, dur: 0.15 }, // A4
        { note: 523.25, dur: 0.15 }, // C5
        { note: 659.25, dur: 0.15 }, // E5
        { note: 523.25, dur: 0.15 }, // C5
        { note: 493.88, dur: 0.15 }, // B4
        { note: 440.00, dur: 0.15 }, // A4
        { note: 392.00, dur: 0.15 }, // G4
        { note: 440.00, dur: 0.15 }, // A4
    ];

    bgmNoteIndex = 0;

    function playNextNote() {
        if (!isBgmPlaying || currentBgmType !== 'battle' || !audioCtx) return;

        const { note, dur } = melody[bgmNoteIndex % melody.length];

        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(note, audioCtx.currentTime);

        const filter = audioCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1500, audioCtx.currentTime);

        gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + dur * 0.8);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(bgmGain);

        osc.start();
        osc.stop(audioCtx.currentTime + dur);

        bgmNoteIndex++;
    }

    playNextNote();
    bgmIntervalId = setInterval(playNextNote, 200);

    // ベースドラム風
    let kickIndex = 0;
    function playKick() {
        if (!isBgmPlaying || currentBgmType !== 'battle' || !audioCtx) return;

        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(80, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(40, audioCtx.currentTime + 0.1);

        gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.2);

        osc.connect(gain);
        gain.connect(bgmGain);

        osc.start();
        osc.stop(audioCtx.currentTime + 0.2);

        kickIndex++;
    }

    playKick();
    const kickIntervalId = setInterval(playKick, 400);
    bgmOscillators.push({ stop: () => clearInterval(kickIntervalId) });
}

// 旧startBGMはstartBattleBGMへのエイリアス
function startBGM() {
    startBattleBGM();
}

function stopBGM() {
    if (bgmIntervalId) {
        clearInterval(bgmIntervalId);
        bgmIntervalId = null;
    }
    bgmOscillators.forEach(osc => {
        try {
            if (typeof osc.stop === 'function') osc.stop();
        } catch (e) { }
    });
    bgmOscillators = [];
    isBgmPlaying = false;
    currentBgmType = null;
}

function setBgmVolume(vol) {
    bgmVolume = Math.max(0, Math.min(1, vol));
    if (bgmGain && audioCtx) {
        const baseGain = currentBgmType === 'lobby' ? 0.12 : 0.10;
        bgmGain.gain.setValueAtTime(baseGain * bgmVolume, audioCtx.currentTime);
    }
}

function setSfxVolume(vol) {
    sfxVolume = Math.max(0, Math.min(1, vol));
}

let lastBgmType = null;

function toggleSound() {
    soundEnabled = !soundEnabled;
    if (!soundEnabled) {
        lastBgmType = currentBgmType;
        stopBGM();
    } else {
        // サウンドをオンにしたらBGMを再開
        if (lastBgmType === 'lobby') {
            startLobbyBGM();
        } else if (lastBgmType === 'battle') {
            startBattleBGM();
        }
    }
    return soundEnabled;
}

// ==================== Hiragana Chart (Standard layout) ====================
// 標準的な五十音表（横書き）
const HIRAGANA_ROWS = [
    ['あ', 'い', 'う', 'え', 'お'],
    ['か', 'き', 'く', 'け', 'こ'],
    ['さ', 'し', 'す', 'せ', 'そ'],
    ['た', 'ち', 'つ', 'て', 'と'],
    ['な', 'に', 'ぬ', 'ね', 'の'],
    ['は', 'ひ', 'ふ', 'へ', 'ほ'],
    ['ま', 'み', 'む', 'め', 'も'],
    ['や', '', 'ゆ', '', 'よ'],
    ['ら', 'り', 'る', 'れ', 'ろ'],
    ['わ', '', 'を', '', 'ん'],
    ['が', 'ぎ', 'ぐ', 'げ', 'ご'],
    ['ざ', 'じ', 'ず', 'ぜ', 'ぞ'],
    ['だ', 'ぢ', 'づ', 'で', 'ど'],
    ['ば', 'び', 'ぶ', 'べ', 'ぼ'],
    ['ぱ', 'ぴ', 'ぷ', 'ぺ', 'ぽ'],
    ['ぁ', 'ぃ', 'ぅ', 'ぇ', 'ぉ'],
    ['ゃ', 'ゅ', 'ょ', 'っ', 'ゔ'],
    ['ー', '', '', '', ''],
];

// マスク記号（サイバーパンク風）
const MASK_CHAR = '◆';

// ==================== DOM Elements ====================
const screens = {
    title: document.getElementById('screen-title'),
    create: document.getElementById('screen-create'),
    join: document.getElementById('screen-join'),
    lobby: document.getElementById('screen-lobby'),
    wordInput: document.getElementById('screen-word-input'),
    battle: document.getElementById('screen-battle'),
    result: document.getElementById('screen-result')
};

// ==================== Utility Functions ====================
function showScreen(screenName) {
    Object.values(screens).forEach(s => s.classList.remove('active'));
    screens[screenName].classList.add('active');

    // タイトル画面に戻ったらセッションをクリア
    if (screenName === 'title') {
        localStorage.removeItem('moji_session');
    }
}

function showToast(message, type = 'info') {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = 'toast show ' + type;
    setTimeout(() => toast.classList.remove('show'), 3000);
}

function normalizeToHiragana(str) {
    return str.replace(/[\u30A1-\u30F6]/g, (match) => {
        return String.fromCharCode(match.charCodeAt(0) - 0x60);
    });
}

// ==================== WebSocket ====================
function connect() {
    return new Promise((resolve, reject) => {
        ws = new WebSocket(WS_URL);

        ws.onopen = () => {
            console.log('Connected to server');
            resolve();
        };

        ws.onerror = (error) => {
            console.error('WebSocket error:', error);
            reject(error);
        };

        ws.onclose = () => {
            console.log('Disconnected from server');
            showToast('サーバーから切断されました', 'error');
        };

        ws.onmessage = (event) => {
            const data = JSON.parse(event.data);
            handleMessage(data);
        };
    });
}

function send(type, data = {}) {
    if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type, ...data }));
    }
}

function handleMessage(data) {
    console.log('Received:', data);

    switch (data.type) {
        case 'room.created':
            playerId = data.playerId;
            roomId = data.roomId;
            isHost = true;
            // セッション情報を保存
            localStorage.setItem('moji_session', JSON.stringify({ playerId, roomId }));
            showScreen('lobby');
            startLobbyBGM();
            break;

        case 'room.joined':
            playerId = data.playerId;
            roomId = data.roomId;
            isHost = false;
            // セッション情報を保存
            localStorage.setItem('moji_session', JSON.stringify({ playerId, roomId }));
            showScreen('lobby');
            startLobbyBGM();
            break;

        case 'room.rejoined':
            playerId = data.playerId;
            roomId = data.roomId;
            isHost = data.isHost;
            showToast('ゲームに再接続しました', 'success');
            break;

        case 'room.state':
            roomState = data.room;
            updateUI();
            break;

        case 'game.phaseChanged':
            handlePhaseChange(data.phase);
            break;

        case 'attack.result':
            handleAttackResult(data);
            break;

        case 'error':
            showToast(data.message, 'error');
            break;
    }
}

function handlePhaseChange(phase) {
    switch (phase) {
        case 'WORD_INPUT':
            // 入力フォームをリセット
            const wordInput = document.getElementById('word-input');
            wordInput.value = '';
            wordInput.disabled = false;
            document.getElementById('word-char-count').textContent = '0';
            document.getElementById('btn-submit-word').disabled = false;

            showScreen('wordInput');
            playSound('start');
            startBattleBGM();
            break;
        case 'BATTLE':
            showScreen('battle');
            playSound('start');
            startBattleBGM();
            break;
        case 'RESULT':
            showScreen('result');
            stopBGM();
            playSound('victory');
            break;
        case 'LOBBY':
            showScreen('lobby');
            startLobbyBGM();
            break;
    }
}

function handleAttackResult(data) {
    if (data.isHit) {
        showToast(`「${data.char}」がヒット！`, 'success');
        playSound('hit');
    } else {
        showToast(`「${data.char}」はミス...`, 'info');
        playSound('miss');
    }

    if (data.newlyEliminated && data.newlyEliminated.length > 0) {
        setTimeout(() => {
            playSound('eliminate');
            data.newlyEliminated.forEach(e => {
                showToast(`${e.playerName} が脱落！`, 'error');
            });
        }, 300);
    }
}

// ==================== UI Updates ====================
function updateUI() {
    if (!roomState) return;

    // Update based on current phase
    switch (roomState.phase) {
        case 'LOBBY':
            updateLobbyUI();
            break;
        case 'WORD_INPUT':
            updateWordInputUI();
            break;
        case 'BATTLE':
            updateBattleUI();
            break;
        case 'RESULT':
            updateResultUI();
            break;
    }
}

function updateLobbyUI() {
    document.getElementById('lobby-room-id').textContent = roomState.roomId;
    document.getElementById('lobby-topic').textContent = roomState.topic;
    document.getElementById('lobby-max-length').textContent = roomState.maxWordLength;

    const playersList = document.getElementById('lobby-players');
    const players = Object.values(roomState.players);
    playersList.innerHTML = '';

    players.forEach(p => {
        const li = document.createElement('li');
        li.textContent = p.name;
        if (p.playerId === roomState.hostPlayerId) {
            li.classList.add('host');
        }
        if (!p.connected) {
            li.classList.add('disconnected');
        }
        playersList.appendChild(li);
    });

    document.getElementById('player-count').textContent = `${players.length}/8`;

    // Show start button and edit button for host only
    const isHost = playerId === roomState.hostPlayerId;
    const startBtn = document.getElementById('btn-start-game');
    startBtn.style.display = isHost ? 'block' : 'none';
    startBtn.disabled = players.length < 2;

    // Show edit settings button for host
    const editBtn = document.getElementById('btn-edit-settings');
    editBtn.style.display = isHost ? 'block' : 'none';

    // Update edit form values
    document.getElementById('edit-topic').value = roomState.topic;
    document.getElementById('edit-length').value = roomState.maxWordLength;
}

function updateWordInputUI() {
    document.getElementById('input-topic').textContent = roomState.topic;
    document.getElementById('input-max-length').textContent = roomState.maxWordLength;
    document.getElementById('word-max-count').textContent = roomState.maxWordLength;

    const players = Object.values(roomState.players);
    const committed = players.filter(p => p.wordCommitted).length;
    document.getElementById('commit-status').textContent = `確定: ${committed}/${players.length}`;

    const myPlayer = roomState.players[playerId];
    if (myPlayer && myPlayer.wordCommitted) {
        document.getElementById('btn-submit-word').disabled = true;
        document.getElementById('word-input').disabled = true;
    }
}

function updateBattleUI() {
    // Update current attacker
    const activePlayer = roomState.players[roomState.activePlayerId];
    const attackerName = activePlayer ? activePlayer.name : '-';
    const attackerEl = document.getElementById('current-attacker');
    const wasMyTurn = attackerEl.dataset.isMyTurn === 'true';
    attackerEl.textContent = attackerName;

    const isMyTurn = roomState.activePlayerId === playerId;
    attackerEl.parentElement.style.borderColor = isMyTurn ? '#00ff66' : '#ff00ff';

    // Play turn notification sound when it becomes my turn
    if (isMyTurn && !wasMyTurn && roomState.phase === 'BATTLE') {
        playSound('turn');
    }
    attackerEl.dataset.isMyTurn = isMyTurn;

    // Update players grid
    const playersGrid = document.getElementById('battle-players');
    const previousWords = {};
    // 前の状態を保存（開示エフェクト用）
    playersGrid.querySelectorAll('.player-card').forEach(card => {
        const pid = card.dataset.playerId;
        if (pid) previousWords[pid] = card.querySelector('.word-display')?.textContent || '';
    });
    playersGrid.innerHTML = '';

    roomState.playerOrder.forEach(pid => {
        const player = roomState.players[pid];
        if (!player) return;

        // 制限文字数分のマスク表示（他プレイヤーには実際の文字数を隠す）
        const maxLen = roomState.maxWordLength;
        let displayWord = '';

        if (pid === playerId) {
            // 自分の単語は完全に表示（myWordがあれば使用）
            displayWord = player.myWord || player.revealedWord || MASK_CHAR.repeat(player.wordLength);
        } else {
            // 他プレイヤーは制限文字数分のマスクで表示
            if (player.revealedWord) {
                displayWord = player.revealedWord.replace(/○/g, MASK_CHAR);
                // 制限文字数まで埋める
                while (displayWord.length < maxLen) {
                    displayWord += MASK_CHAR;
                }
            } else {
                displayWord = MASK_CHAR.repeat(maxLen);
            }
        }

        const card = document.createElement('div');
        card.className = 'player-card';
        card.dataset.playerId = pid;
        if (pid === roomState.activePlayerId) card.classList.add('active');
        if (player.eliminated) card.classList.add('eliminated');

        // 開示エフェクト：新しく開示された文字にアニメーション
        const prevWord = previousWords[pid] || '';
        let wordHtml = '';

        if (pid === playerId && player.revealedMask) {
            // 自分のカード：開示された文字をハイライト
            for (let i = 0; i < displayWord.length; i++) {
                const char = displayWord[i];
                const isRevealed = player.revealedMask[i];
                const prevChar = prevWord[i] || '';
                const wasRevealed = prevChar !== MASK_CHAR && prevChar !== '';
                const isNewlyRevealed = isRevealed && !wasRevealed;

                if (isNewlyRevealed) {
                    wordHtml += `<span class="char-revealed">${char}</span>`;
                    playSound('reveal');
                } else if (isRevealed) {
                    wordHtml += `<span class="char-cell char-hit">${char}</span>`;
                } else {
                    wordHtml += `<span class="char-cell">${char}</span>`;
                }
            }
        } else {
            // 他プレイヤーのカード
            for (let i = 0; i < displayWord.length; i++) {
                const char = displayWord[i];
                const prevChar = prevWord[i] || '';
                const isNewlyRevealed = char !== MASK_CHAR && prevChar === MASK_CHAR;
                if (isNewlyRevealed) {
                    wordHtml += `<span class="char-revealed">${char}</span>`;
                    playSound('reveal');
                } else {
                    wordHtml += `<span class="char-cell ${char === MASK_CHAR ? 'masked' : ''}">${char}</span>`;
                }
            }
        }

        card.innerHTML = `
            <div class="name">${player.name}</div>
            <div class="word-display">${wordHtml}</div>
            ${player.eliminated ? '<span class="status-badge">脱落</span>' : ''}
        `;

        playersGrid.appendChild(card);
    });

    // Update hiragana grid
    updateHiraganaGrid();

    // Update attack log
    updateBattleLog();
}

function updateHiraganaGrid() {
    const grid = document.getElementById('hiragana-grid');
    grid.innerHTML = '';

    const usedChars = new Set(roomState.usedChars);
    const isMyTurn = roomState.activePlayerId === playerId;
    const myPlayer = roomState.players[playerId];
    const canAttack = isMyTurn && !myPlayer?.eliminated;

    // 標準横書きレイアウト：行ごとに配置
    HIRAGANA_ROWS.forEach(row => {
        const rowDiv = document.createElement('div');
        rowDiv.className = 'hiragana-row';

        row.forEach(char => {
            const btn = document.createElement('button');
            btn.className = 'hiragana-btn';

            if (char === '') {
                btn.classList.add('empty');
                btn.disabled = true;
            } else {
                btn.textContent = char;
                if (usedChars.has(char)) {
                    btn.classList.add('used');
                    btn.disabled = true;
                } else if (!canAttack) {
                    btn.disabled = true;
                } else {
                    btn.onclick = () => attackChar(char);
                }
            }

            rowDiv.appendChild(btn);
        });

        grid.appendChild(rowDiv);
    });
}

function updateBattleLog() {
    const logContainer = document.getElementById('battle-log');
    logContainer.innerHTML = '';

    if (!roomState.attackLog) return;

    roomState.attackLog.forEach(log => {
        const entry = document.createElement('div');
        entry.className = 'log-entry ' + (log.isHit ? 'hit' : 'miss');

        let text = `${log.attacker} → 「<span class="char">${log.char}</span>」`;
        if (log.isHit) {
            const hitInfo = log.hits.map(h => `${h.name}(${h.count})`).join(', ');
            text += ` ヒット: ${hitInfo}`;
        } else {
            text += ' ミス';
        }

        if (log.eliminated && log.eliminated.length > 0) {
            text += ` <span class="eliminated">💀 ${log.eliminated.join(', ')}</span>`;
        }

        entry.innerHTML = text;
        logContainer.appendChild(entry);
    });

    logContainer.scrollTop = logContainer.scrollHeight;
}

function updateResultUI() {
    const winner = roomState.players[roomState.winner];

    if (winner) {
        document.getElementById('result-title').textContent = '勝者';
        document.getElementById('winner-name').textContent = winner.name;
    } else {
        document.getElementById('result-title').textContent = '引き分け';
        document.getElementById('winner-name').textContent = '';
    }

    // Show all words (Sorted by Ranking)
    const resultList = document.getElementById('result-words');
    resultList.innerHTML = '';

    // 順位順にソートするために配列に変換
    const rankedPlayers = roomState.playerOrder.map(pid => {
        const player = roomState.players[pid];
        const rank = roomState.rankings ? roomState.rankings[pid] : null;
        return { pid, ...player, rank: rank || 999 };
    }).sort((a, b) => a.rank - b.rank);

    rankedPlayers.forEach(player => {
        const li = document.createElement('li');
        if (player.pid === roomState.winner) li.classList.add('winner');
        else if (player.eliminated) li.classList.add('eliminated');

        let rankBadge = '';
        if (player.rank === 1) rankBadge = '<span class="rank-badge rank-1">👑 1st</span>';
        else if (player.rank === 2) rankBadge = '<span class="rank-badge rank-2">🥈 2nd</span>';
        else if (player.rank === 3) rankBadge = '<span class="rank-badge rank-3">🥉 3rd</span>';
        else if (player.rank < 999) rankBadge = `<span class="rank-badge rank-other">${player.rank}th</span>`;

        li.innerHTML = `
      <div class="result-player-info">
        ${rankBadge}
        <span class="name">${player.name}</span>
      </div>
      <span class="word">${player.revealedWord}</span>
    `;

        resultList.appendChild(li);
    });

    // Show restart button for host
    document.getElementById('btn-restart').style.display =
        playerId === roomState.hostPlayerId ? 'block' : 'none';
}

// ==================== Actions ====================
function attackChar(char) {
    send('attack.chooseChar', { char });
}
// ==================== Beforeunload Warning ====================
window.addEventListener('beforeunload', (e) => {
    // ゲーム中（ロビー、単語入力、バトル中）の場合のみ警告
    if (roomState && ['LOBBY', 'WORD_INPUT', 'BATTLE'].includes(roomState.phase)) {
        e.preventDefault();
        e.returnValue = '';
        return '';
    }
});

// ==================== Event Listeners ====================
document.addEventListener('DOMContentLoaded', async () => {
    // 保存されたセッションがあれば再接続を試みる
    const savedSession = localStorage.getItem('moji_session');
    if (savedSession) {
        try {
            const session = JSON.parse(savedSession);
            if (session.playerId && session.roomId) {
                await connect();
                send('room.rejoin', { playerId: session.playerId, roomId: session.roomId });
            }
        } catch (e) {
            console.log('セッション復元失敗:', e);
            localStorage.removeItem('moji_session');
        }
    }

    // Title screen buttons
    document.getElementById('btn-create-room').onclick = () => { playSound('click'); showScreen('create'); };
    document.getElementById('btn-join-room').onclick = () => { playSound('click'); showScreen('join'); };

    // Create room
    document.getElementById('btn-back-create').onclick = () => showScreen('title');
    document.getElementById('btn-do-create').onclick = async () => {
        const name = document.getElementById('create-name').value.trim();
        const topic = document.getElementById('create-topic').value.trim();
        let maxWordLength = parseInt(document.getElementById('create-length').value) || 5;

        // 文字数制限のバリデーション（2〜10）
        maxWordLength = Math.max(2, Math.min(10, maxWordLength));

        if (!name || !topic) {
            showToast('名前とお題を入力してください', 'error');
            return;
        }

        try {
            await connect();
            send('room.create', { name, topic, maxWordLength });
        } catch (e) {
            showToast('サーバーに接続できません', 'error');
        }
    };

    // Join room
    document.getElementById('btn-back-join').onclick = () => showScreen('title');
    document.getElementById('btn-do-join').onclick = async () => {
        const name = document.getElementById('join-name').value.trim();
        const joinRoomId = document.getElementById('join-room-id').value.trim().toUpperCase();

        if (!name || !joinRoomId) {
            showToast('名前とルームIDを入力してください', 'error');
            return;
        }

        try {
            await connect();
            send('room.join', { name, roomId: joinRoomId });
        } catch (e) {
            showToast('サーバーに接続できません', 'error');
        }
    };

    // Lobby
    document.getElementById('btn-copy-room').onclick = () => {
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(roomState.roomId)
                .then(() => showToast('ルームIDをコピーしました', 'success'))
                .catch(() => copyFallback(roomState.roomId));
        } else {
            copyFallback(roomState.roomId);
        }
    };

    function copyFallback(text) {
        const textArea = document.createElement("textarea");
        textArea.value = text;
        textArea.style.position = "fixed";
        textArea.style.left = "-9999px";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        try {
            document.execCommand('copy');
            showToast('ルームIDをコピーしました', 'success');
        } catch (err) {
            showToast('コピーに失敗しました', 'error');
        }
        document.body.removeChild(textArea);
    }

    document.getElementById('btn-start-game').onclick = () => {
        send('game.start');
    };

    // ロビー設定変更
    document.getElementById('btn-edit-settings').onclick = () => {
        const viewEl = document.getElementById('lobby-settings-view');
        const editEl = document.getElementById('lobby-settings-edit');
        const editBtn = document.getElementById('btn-edit-settings');

        if (editEl.style.display === 'none') {
            viewEl.style.display = 'none';
            editEl.style.display = 'block';
            editBtn.textContent = '❌ キャンセル';
        } else {
            viewEl.style.display = 'flex';
            editEl.style.display = 'none';
            editBtn.textContent = '⚙️ 設定変更';
        }
    };

    document.getElementById('btn-save-settings').onclick = () => {
        const topic = document.getElementById('edit-topic').value.trim();
        const maxWordLength = document.getElementById('edit-length').value;

        if (!topic) {
            showToast('お題を入力してください', 'error');
            return;
        }

        send('room.updateSettings', { topic, maxWordLength: parseInt(maxWordLength) });

        // UIを戻す
        document.getElementById('lobby-settings-view').style.display = 'flex';
        document.getElementById('lobby-settings-edit').style.display = 'none';
        document.getElementById('btn-edit-settings').textContent = '⚙️ 設定変更';

        showToast('設定を更新しました', 'success');
    };

    // Word input
    const wordInput = document.getElementById('word-input');
    wordInput.oninput = () => {
        // 入力時はカウントのみ（カタカナをひらがな換算）
        const normalized = normalizeToHiragana(wordInput.value);
        document.getElementById('word-char-count').textContent = normalized.length;
    };

    document.getElementById('btn-submit-word').onclick = () => {
        let word = wordInput.value.trim();
        if (!word) {
            showToast('単語を入力してください', 'error');
            return;
        }

        // カタカナをひらがなに変換
        word = normalizeToHiragana(word);

        // ひらがなのみかチェック（ひらがな: \u3041-\u3096、長音: ー）
        const hiraganaOnly = /^[\u3041-\u3096\u30FC]+$/;
        if (!hiraganaOnly.test(word)) {
            showToast('ひらがなのみで入力してください', 'error');
            return;
        }

        send('word.submit', { word });
    };

    // Result
    document.getElementById('btn-restart').onclick = () => {
        send('game.restart');
    };

    document.getElementById('btn-back-lobby').onclick = () => {
        send('game.restart');
    };

    // Sound toggle
    document.getElementById('btn-sound-toggle').onclick = (e) => {
        const isEnabled = toggleSound();
        e.target.textContent = isEnabled ? '🔊' : '🔇';
        e.target.classList.toggle('muted', !isEnabled);
    };

    // Volume controls
    document.getElementById('bgm-volume').oninput = (e) => {
        setBgmVolume(e.target.value / 100);
    };

    document.getElementById('sfx-volume').oninput = (e) => {
        setSfxVolume(e.target.value / 100);
    };
});
