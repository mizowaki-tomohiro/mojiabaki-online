const WebSocket = require('ws');
const http = require('http');
const path = require('path');
const fs = require('fs');

// ================== Configuration ==================
const PORT = process.env.PORT || 3000;
const RECONNECT_TIMEOUT = 60000; // 60 seconds

// ================== Utility Functions ==================
function generateId(length = 6) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

function normalizeToHiragana(str) {
  return str.replace(/[\u30A1-\u30F6]/g, (match) => {
    return String.fromCharCode(match.charCodeAt(0) - 0x60);
  }).replace(/[0-9]/g, (match) => {
    const zenNum = ['０', '１', '２', '３', '４', '５', '６', '７', '８', '９'];
    return zenNum[parseInt(match)];
  });
}

function isValidChar(char) {
  // Check if it's a valid hiragana character (あ-ん, including small chars)
  const code = char.charCodeAt(0);
  return (code >= 0x3041 && code <= 0x3096) || // Hiragana
    (code >= 0x30A1 && code <= 0x30F6);   // Katakana
}

// ================== Hiragana Chart ==================
const HIRAGANA_CHART = [
  'あ', 'い', 'う', 'え', 'お',
  'か', 'き', 'く', 'け', 'こ',
  'さ', 'し', 'す', 'せ', 'そ',
  'た', 'ち', 'つ', 'て', 'と',
  'な', 'に', 'ぬ', 'ね', 'の',
  'は', 'ひ', 'ふ', 'へ', 'ほ',
  'ま', 'み', 'む', 'め', 'も',
  'や', 'ゆ', 'よ',
  'ら', 'り', 'る', 'れ', 'ろ',
  'わ', 'を', 'ん',
  'が', 'ぎ', 'ぐ', 'げ', 'ご',
  'ざ', 'じ', 'ず', 'ぜ', 'ぞ',
  'だ', 'ぢ', 'づ', 'で', 'ど',
  'ば', 'び', 'ぶ', 'べ', 'ぼ',
  'ぱ', 'ぴ', 'ぷ', 'ぺ', 'ぽ',
  'ぁ', 'ぃ', 'ぅ', 'ぇ', 'ぉ',
  'ゃ', 'ゅ', 'ょ', 'っ', 'ー'
];

// ================== Game State ==================
const rooms = new Map();
const playerSockets = new Map(); // playerId -> ws

class Player {
  constructor(id, name) {
    this.playerId = id;
    this.name = name;
    this.connected = true;
    this.eliminated = false;
    this.wordCommitted = false;
    this.secretWord = '';
    this.normalizedWord = '';
    this.revealedMask = [];
    this.disconnectTimer = null;
  }

  getPublicState() {
    return {
      playerId: this.playerId,
      name: this.name,
      connected: this.connected,
      eliminated: this.eliminated,
      wordCommitted: this.wordCommitted,
      revealedMask: this.revealedMask,
      wordLength: this.normalizedWord.length
    };
  }

  getRevealedWord() {
    if (this.normalizedWord.length === 0) return '';
    return this.normalizedWord.split('').map((char, i) => {
      return this.revealedMask[i] ? char : '○';
    }).join('');
  }

  isFullyRevealed() {
    return this.revealedMask.length > 0 && this.revealedMask.every(v => v);
  }
}

class Room {
  constructor(id, hostId, topic, maxWordLength) {
    this.roomId = id;
    this.hostPlayerId = hostId;
    this.phase = 'LOBBY';
    this.topic = topic;
    this.maxWordLength = maxWordLength;
    this.players = new Map();
    this.playerOrder = [];
    this.activePlayerIndex = 0;
    this.usedChars = new Set();
    this.attackLog = [];
    this.createdAt = Date.now();
    this.winner = null;
    this.rankings = new Map(); // playerId -> rank (number)
  }

  get activePlayerId() {
    if (this.playerOrder.length === 0) return null;
    return this.playerOrder[this.activePlayerIndex];
  }

  addPlayer(player) {
    this.players.set(player.playerId, player);
  }

  removePlayer(playerId) {
    this.players.delete(playerId);
    this.playerOrder = this.playerOrder.filter(id => id !== playerId);
  }

  getAlivePlayers() {
    return Array.from(this.players.values()).filter(p => !p.eliminated && p.connected);
  }

  getState(forPlayerId = null) {
    const players = {};
    const isResult = this.phase === 'RESULT';

    this.players.forEach((p, id) => {
      const baseState = {
        ...p.getPublicState(),
        revealedWord: isResult ? p.normalizedWord : p.getRevealedWord()
      };

      // 自分自身には自分の単語全体を送信
      if (forPlayerId && id === forPlayerId) {
        baseState.myWord = p.normalizedWord;
      }

      players[id] = baseState;
    });

    return {
      roomId: this.roomId,
      hostPlayerId: this.hostPlayerId,
      phase: this.phase,
      topic: this.topic,
      maxWordLength: this.maxWordLength,
      players,
      playerOrder: this.playerOrder,
      activePlayerId: this.activePlayerId,
      usedChars: Array.from(this.usedChars),
      attackLog: this.attackLog.slice(-20),
      winner: this.winner,
      rankings: Object.fromEntries(this.rankings)
    };
  }

  startGame() {
    if (this.players.size < 2) return false;

    this.phase = 'WORD_INPUT';
    this.playerOrder = Array.from(this.players.keys());
    // Shuffle
    for (let i = this.playerOrder.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.playerOrder[i], this.playerOrder[j]] = [this.playerOrder[j], this.playerOrder[i]];
    }
    return true;
  }

  allWordsCommitted() {
    return Array.from(this.players.values()).every(p => p.wordCommitted);
  }

  startBattle() {
    this.phase = 'BATTLE';
    this.activePlayerIndex = 0;
    this.usedChars = new Set();
    this.attackLog = [];
    this.skipEliminatedPlayers();
  }

  skipEliminatedPlayers() {
    const alive = this.getAlivePlayers();
    if (alive.length <= 1) return;

    let attempts = 0;
    while (attempts < this.playerOrder.length) {
      const currentPlayer = this.players.get(this.activePlayerId);
      if (currentPlayer && !currentPlayer.eliminated && currentPlayer.connected) {
        break;
      }
      this.nextPlayer();
      attempts++;
    }
  }

  nextPlayer() {
    this.activePlayerIndex = (this.activePlayerIndex + 1) % this.playerOrder.length;
  }

  processAttack(attackerId, char) {
    const normalizedChar = normalizeToHiragana(char);

    if (this.usedChars.has(normalizedChar)) {
      return { success: false, error: 'CHAR_ALREADY_USED' };
    }

    if (this.activePlayerId !== attackerId) {
      return { success: false, error: 'NOT_YOUR_TURN' };
    }

    this.usedChars.add(normalizedChar);

    const hits = [];
    const newlyEliminated = [];

    this.players.forEach((player, playerId) => {
      if (player.eliminated) return;

      const indices = [];
      for (let i = 0; i < player.normalizedWord.length; i++) {
        if (player.normalizedWord[i] === normalizedChar && !player.revealedMask[i]) {
          player.revealedMask[i] = true;
          indices.push(i);
        }
      }

      if (indices.length > 0) {
        hits.push({ playerId, playerName: player.name, indices });

        if (player.isFullyRevealed()) {
          player.eliminated = true;
          newlyEliminated.push({ playerId, playerName: player.name });
        }
      }
    });

    const attacker = this.players.get(attackerId);
    const isHit = hits.length > 0;

    this.attackLog.push({
      attacker: attacker.name,
      char: normalizedChar,
      isHit,
      hits: hits.map(h => ({ name: h.playerName, count: h.indices.length })),
      eliminated: newlyEliminated.map(e => e.playerName)
    });

    // Check for elimination rank
    if (newlyEliminated.length > 0) {
      const aliveCount = this.getAlivePlayers().length;
      newlyEliminated.forEach(p => {
        // 脱落した時点での生存人数 + 1 がその人の順位
        // (例: 4人プレイ、1人脱落して残り3人なら、脱落者は4位)
        if (!this.rankings.has(p.playerId)) {
          this.rankings.set(p.playerId, aliveCount + 1);
        }
      });
    }

    // Check for winner
    const alivePlayers = this.getAlivePlayers();
    if (alivePlayers.length === 1) {
      this.winner = alivePlayers[0].playerId;
      this.phase = 'RESULT';
      // 勝者は1位
      this.rankings.set(this.winner, 1);
    } else if (alivePlayers.length === 0) {
      // 全員脱落（稀なケース）
      this.phase = 'RESULT';
    } else {
      // 攻撃者が自滅した場合、次のプレイヤーに移動
      const attacker = this.players.get(attackerId);
      if (attacker && attacker.eliminated) {
        this.nextPlayer();
        this.skipEliminatedPlayers();
      } else if (!isHit) {
        // Miss - next player
        this.nextPlayer();
        this.skipEliminatedPlayers();
      }
      // If hit and attacker still alive, same player continues
    }

    return {
      success: true,
      char: normalizedChar,
      isHit,
      hits,
      newlyEliminated,
      continuesTurn: isHit && this.phase === 'BATTLE' && !this.players.get(attackerId)?.eliminated
    };
  }

  resetForNewGame() {
    this.phase = 'LOBBY';
    this.playerOrder = [];
    this.activePlayerIndex = 0;
    this.usedChars = new Set();
    this.attackLog = [];
    this.winner = null;
    this.rankings.clear(); // 順位データをリセット

    this.players.forEach(player => {
      player.eliminated = false;
      player.wordCommitted = false;
      player.secretWord = '';
      player.normalizedWord = '';
      player.revealedMask = [];
    });
  }
}

// ================== HTTP Server for Static Files ==================
const server = http.createServer((req, res) => {
  let filePath = path.join(__dirname, '..', 'client', req.url === '/' ? 'index.html' : req.url);

  const extname = path.extname(filePath);
  const contentTypes = {
    '.html': 'text/html',
    '.css': 'text/css',
    '.js': 'application/javascript',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.gif': 'image/gif'
  };

  const contentType = contentTypes[extname] || 'text/plain';

  fs.readFile(filePath, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT') {
        res.writeHead(404);
        res.end('Not Found');
      } else {
        res.writeHead(500);
        res.end('Server Error');
      }
    } else {
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(content);
    }
  });
});

// ================== WebSocket Server ==================
const wss = new WebSocket.Server({ server });

function send(ws, type, data) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type, ...data }));
  }
}

function broadcast(room, type, data) {
  room.players.forEach((player, playerId) => {
    const ws = playerSockets.get(playerId);
    if (ws) {
      send(ws, type, data);
    }
  });
}

function broadcastRoomState(room) {
  room.players.forEach((player, playerId) => {
    const ws = playerSockets.get(playerId);
    if (ws) {
      send(ws, 'room.state', { room: room.getState(playerId) });
    }
  });
}

wss.on('connection', (ws) => {
  let playerId = null;
  let roomId = null;

  ws.on('message', (message) => {
    try {
      const data = JSON.parse(message);

      switch (data.type) {
        case 'room.create': {
          const { name, topic, maxWordLength } = data;

          if (!name || !topic || !maxWordLength) {
            send(ws, 'error', { code: 'INVALID_PARAMS', message: '必須パラメータが不足しています' });
            return;
          }

          playerId = generateId(8);
          roomId = generateId(6);

          // 文字数制限のバリデーション（2〜10）
          const clampedMaxWordLength = Math.max(2, Math.min(10, parseInt(maxWordLength) || 5));

          const player = new Player(playerId, name);
          const room = new Room(roomId, playerId, topic, clampedMaxWordLength);
          room.addPlayer(player);

          rooms.set(roomId, room);
          playerSockets.set(playerId, ws);

          send(ws, 'room.created', { roomId, playerId });
          broadcastRoomState(room);
          break;
        }

        case 'room.join': {
          const { roomId: joinRoomId, name } = data;

          const room = rooms.get(joinRoomId);
          if (!room) {
            send(ws, 'error', { code: 'ROOM_NOT_FOUND', message: 'ルームが見つかりません' });
            return;
          }

          if (room.players.size >= 8) {
            send(ws, 'error', { code: 'ROOM_FULL', message: 'ルームが満員です' });
            return;
          }

          if (room.phase !== 'LOBBY') {
            send(ws, 'error', { code: 'GAME_IN_PROGRESS', message: 'ゲームが進行中です' });
            return;
          }

          // Check for duplicate names
          let uniqueName = name;
          let counter = 1;
          while (Array.from(room.players.values()).some(p => p.name === uniqueName)) {
            uniqueName = `${name}${counter++}`;
          }

          playerId = generateId(8);
          roomId = joinRoomId;

          const player = new Player(playerId, uniqueName);
          room.addPlayer(player);
          playerSockets.set(playerId, ws);

          send(ws, 'room.joined', { roomId, playerId, name: uniqueName });
          broadcastRoomState(room);
          break;
        }

        case 'room.rejoin': {
          const { playerId: rejoinPlayerId, roomId: rejoinRoomId } = data;

          const room = rooms.get(rejoinRoomId);
          if (!room) {
            send(ws, 'error', { code: 'ROOM_NOT_FOUND', message: 'ルームが見つかりません' });
            return;
          }

          const player = room.players.get(rejoinPlayerId);
          if (!player) {
            send(ws, 'error', { code: 'PLAYER_NOT_FOUND', message: 'プレイヤーが見つかりません' });
            return;
          }

          // 既存のプレイヤーとして再接続
          playerId = rejoinPlayerId;
          roomId = rejoinRoomId;
          player.connected = true;

          // 切断タイマーをクリア
          if (player.disconnectTimer) {
            clearTimeout(player.disconnectTimer);
            player.disconnectTimer = null;
          }

          playerSockets.set(playerId, ws);

          const isHost = room.hostPlayerId === playerId;
          send(ws, 'room.rejoined', { roomId, playerId, isHost });
          broadcastRoomState(room);
          break;
        }

        case 'game.start': {
          const room = rooms.get(roomId);
          if (!room) return;

          if (room.hostPlayerId !== playerId) {
            send(ws, 'error', { code: 'NOT_HOST', message: 'ホストのみがゲームを開始できます' });
            return;
          }

          if (room.players.size < 2) {
            send(ws, 'error', { code: 'NOT_ENOUGH_PLAYERS', message: '2人以上のプレイヤーが必要です' });
            return;
          }

          room.startGame();
          broadcast(room, 'game.phaseChanged', { phase: room.phase });
          broadcastRoomState(room);
          break;
        }

        case 'word.submit': {
          const { word } = data;
          const room = rooms.get(roomId);
          if (!room) return;

          if (room.phase !== 'WORD_INPUT') {
            send(ws, 'error', { code: 'WRONG_PHASE', message: '単語入力フェーズではありません' });
            return;
          }

          const player = room.players.get(playerId);
          if (!player) return;

          if (player.wordCommitted) {
            send(ws, 'error', { code: 'WORD_ALREADY_COMMITTED', message: '単語は既に確定しています' });
            return;
          }

          const normalizedWord = normalizeToHiragana(word);

          if (normalizedWord.length === 0 || normalizedWord.length > room.maxWordLength) {
            send(ws, 'error', { code: 'WORD_TOO_LONG', message: `単語は1〜${room.maxWordLength}文字で入力してください` });
            return;
          }

          player.secretWord = word;
          player.normalizedWord = normalizedWord;
          player.revealedMask = new Array(normalizedWord.length).fill(false);
          player.wordCommitted = true;

          broadcastRoomState(room);

          // Check if all players committed
          if (room.allWordsCommitted()) {
            room.startBattle();
            broadcast(room, 'game.phaseChanged', { phase: room.phase });
            broadcastRoomState(room);
          }
          break;
        }

        case 'attack.chooseChar': {
          const { char } = data;
          const room = rooms.get(roomId);
          if (!room) return;

          if (room.phase !== 'BATTLE') {
            send(ws, 'error', { code: 'WRONG_PHASE', message: 'バトルフェーズではありません' });
            return;
          }

          const result = room.processAttack(playerId, char);

          if (!result.success) {
            send(ws, 'error', { code: result.error, message: getErrorMessage(result.error) });
            return;
          }

          broadcast(room, 'attack.result', {
            attacker: room.players.get(playerId).name,
            char: result.char,
            isHit: result.isHit,
            hits: result.hits,
            newlyEliminated: result.newlyEliminated,
            continuesTurn: result.continuesTurn
          });

          if (room.phase === 'RESULT') {
            broadcast(room, 'game.phaseChanged', { phase: room.phase });
          }

          broadcastRoomState(room);
          break;
        }

        case 'room.updateSettings': {
          const { topic, maxWordLength } = data;
          const room = rooms.get(roomId);
          if (!room) return;

          if (room.hostPlayerId !== playerId) {
            send(ws, 'error', { code: 'NOT_HOST', message: 'ホストのみが設定を変更できます' });
            return;
          }

          if (room.phase !== 'LOBBY') {
            send(ws, 'error', { code: 'WRONG_PHASE', message: 'ロビーでのみ設定を変更できます' });
            return;
          }

          if (topic) room.topic = topic;
          if (maxWordLength) {
            room.maxWordLength = Math.max(2, Math.min(10, parseInt(maxWordLength) || 5));
          }

          broadcastRoomState(room);
          break;
        }

        case 'game.restart': {
          const room = rooms.get(roomId);
          if (!room) return;

          if (room.hostPlayerId !== playerId) {
            send(ws, 'error', { code: 'NOT_HOST', message: 'ホストのみが再戦を開始できます' });
            return;
          }

          room.resetForNewGame();
          broadcast(room, 'game.phaseChanged', { phase: room.phase });
          broadcastRoomState(room);
          break;
        }
      }
    } catch (err) {
      console.error('Error processing message:', err);
      send(ws, 'error', { code: 'INTERNAL_ERROR', message: '内部エラーが発生しました' });
    }
  });

  ws.on('close', () => {
    if (playerId && roomId) {
      const room = rooms.get(roomId);
      if (room) {
        const player = room.players.get(playerId);
        if (player) {
          player.connected = false;

          // Start disconnect timer
          player.disconnectTimer = setTimeout(() => {
            if (room.phase === 'BATTLE') {
              player.eliminated = true;

              // Rank the eliminated player
              const alivePlayers = room.getAlivePlayers();
              if (!room.rankings.has(playerId)) {
                room.rankings.set(playerId, alivePlayers.length + 1);
              }

              // Check for winner
              if (alivePlayers.length === 1) {
                room.winner = alivePlayers[0].playerId;
                room.phase = 'RESULT';
                // Winner is rank 1
                room.rankings.set(room.winner, 1);
                broadcast(room, 'game.phaseChanged', { phase: room.phase });
              } else if (alivePlayers.length === 0) {
                room.phase = 'RESULT';
                broadcast(room, 'game.phaseChanged', { phase: room.phase });
              }

              // Skip if it was their turn
              if (room.activePlayerId === playerId) {
                room.nextPlayer();
                room.skipEliminatedPlayers();
              }
            } else if (room.phase === 'LOBBY') {
              room.removePlayer(playerId);

              // Transfer host if host left
              if (room.hostPlayerId === playerId && room.players.size > 0) {
                room.hostPlayerId = room.players.keys().next().value;
              }

              // Delete room if empty
              if (room.players.size === 0) {
                rooms.delete(roomId);
                return;
              }
            }

            broadcastRoomState(room);
          }, RECONNECT_TIMEOUT);

          broadcastRoomState(room);
        }
      }

      playerSockets.delete(playerId);
    }
  });
});

function getErrorMessage(code) {
  const messages = {
    'NOT_YOUR_TURN': 'あなたのターンではありません',
    'CHAR_ALREADY_USED': 'その文字は既に使用されています',
    'INVALID_CHAR': '無効な文字です',
    'WORD_ALREADY_COMMITTED': '単語は既に確定しています',
    'WORD_TOO_LONG': '単語が長すぎます',
    'ROOM_FULL': 'ルームが満員です',
    'ROOM_NOT_FOUND': 'ルームが見つかりません'
  };
  return messages[code] || 'エラーが発生しました';
}

// ================== Start Server ==================
server.listen(PORT, '0.0.0.0', () => {
  console.log(`🎮 文字暴きオンライン サーバー起動`);
  console.log(`📡 WebSocket & HTTP: http://address:${PORT}`);
  console.log(`🌐 ローカル: http://localhost:${PORT}`);
  console.log(`🌐 外部アクセス: http://[サーバーのIPアドレス]:${PORT}`);
});

// ================== Room Cleanup ==================
// 古いルームや空のルームを定期的にクリーンアップ
const ROOM_CLEANUP_INTERVAL = 5 * 60 * 1000; // 5分ごと
const ROOM_MAX_AGE = 30 * 60 * 1000; // 30分経過したルームを削除

setInterval(() => {
  const now = Date.now();
  let cleanedCount = 0;

  rooms.forEach((room, roomId) => {
    // 全員が切断済みのルームを削除
    const connectedPlayers = Array.from(room.players.values()).filter(p => p.connected);
    if (connectedPlayers.length === 0) {
      rooms.delete(roomId);
      cleanedCount++;
      return;
    }

    // 30分以上経過したルームを削除
    if (now - room.createdAt > ROOM_MAX_AGE) {
      rooms.delete(roomId);
      cleanedCount++;
      return;
    }
  });

  if (cleanedCount > 0) {
    console.log(`🧹 ${cleanedCount}個の古いルームを削除しました（残り${rooms.size}ルーム）`);
  }
}, ROOM_CLEANUP_INTERVAL);
