const GRID_DIMENSION = 20;
const MILESTONE_REWARDS = [0, 40, 60, 100, 120, 180];
const HINT_COST = 100;

let sessionConfig = {
    gridSize: GRID_DIMENSION,
    submode: 'rebuild',
    photoUrl: null,
    coins: 250,
    soundEnabled: true
};

let boardSlots = []; // Array of 400 elements; each is null or { pieceIndex: 0..399 }
let trayPieces = []; // Array of pieceIndex values when in 'rebuild' submode
let selectedSource = null; // { type: 'tray' | 'board', index: number }
let trayScrollIndex = 0;
let walletCoins = 0;
let milestonesClaimed = [];
let activeImageSource = null;

let callbacks = {
    onCoinsChange: null,
    onExitToMyPhoto: null
};

function createDefaultSceneryDataUrl() {
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 400;
    const ctx = canvas.getContext('2d');

    const skyGrad = ctx.createLinearGradient(0, 0, 0, 260);
    skyGrad.addColorStop(0, '#3b9dff');
    skyGrad.addColorStop(1, '#bfe3ff');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, 400, 260);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.ellipse(105, 85, 62, 22, 0, 0, Math.PI * 2);
    ctx.ellipse(295, 110, 74, 24, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#4f7fc4';
    ctx.beginPath();
    ctx.moveTo(0, 240);
    ctx.lineTo(120, 125);
    ctx.lineTo(235, 240);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#689be0';
    ctx.beginPath();
    ctx.moveTo(165, 240);
    ctx.lineTo(295, 115);
    ctx.lineTo(400, 225);
    ctx.lineTo(400, 240);
    ctx.closePath();
    ctx.fill();

    const meadowGrad = ctx.createLinearGradient(0, 235, 0, 400);
    meadowGrad.addColorStop(0, '#72c944');
    meadowGrad.addColorStop(1, '#2c7d24');
    ctx.fillStyle = meadowGrad;
    ctx.fillRect(0, 235, 400, 165);

    ctx.fillStyle = '#3ca32f';
    for (let x = 15; x < 395; x += 38) {
        ctx.beginPath();
        ctx.arc(x, 268 + ((x * 13) % 24), 24, 0, Math.PI * 2);
        ctx.fill();
    }

    return canvas.toDataURL('image/png');
}

function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

function getSolvedCount() {
    return boardSlots.reduce((count, slot, idx) => (slot && slot.pieceIndex === idx ? count + 1 : count), 0);
}

function updateMilestones() {
    const totalTiles = GRID_DIMENSION * GRID_DIMENSION;
    const solved = getSolvedCount();
    const progressRatio = solved / totalTiles;

    const trackEl = document.getElementById('puzzleMilestoneTrack');
    const fillEl = document.getElementById('puzzleMilestoneFill');
    const walletEl = document.getElementById('puzzleWalletCount');
    if (!trackEl) return;

    const steps = trackEl.querySelectorAll('.puzzle-milestone-step');
    MILESTONE_REWARDS.forEach((reward, idx) => {
        const threshold = idx / (MILESTONE_REWARDS.length - 1);
        const reached = idx === 0 || progressRatio >= threshold;
        if (reached && !milestonesClaimed[idx]) {
            milestonesClaimed[idx] = true;
            walletCoins += reward;
        }
        const stepEl = steps[idx];
        if (stepEl) {
            stepEl.classList.toggle('completed', Boolean(milestonesClaimed[idx]));
        }
    });

    if (fillEl) {
        const completedCount = milestonesClaimed.filter(Boolean).length;
        const pct = Math.max(0, Math.min(100, ((completedCount - 1) / (MILESTONE_REWARDS.length - 1)) * 100));
        fillEl.style.width = `${pct}%`;
    }

    if (walletEl) {
        walletEl.textContent = String(walletCoins);
    }
}

function syncCoinsToHost() {
    const coinEl = document.getElementById('puzzleCoinCount');
    if (coinEl) {
        coinEl.textContent = sessionConfig.coins.toLocaleString();
    }
    if (typeof callbacks.onCoinsChange === 'function') {
        callbacks.onCoinsChange(sessionConfig.coins);
    }
}

function getPieceBackgroundStyle(pieceIndex, boardSizePx) {
    const col = pieceIndex % GRID_DIMENSION;
    const row = Math.floor(pieceIndex / GRID_DIMENSION);
    const bgSize = boardSizePx;
    const posX = -(col * (boardSizePx / GRID_DIMENSION));
    const posY = -(row * (boardSizePx / GRID_DIMENSION));

    return {
        backgroundImage: `url("${activeImageSource}")`,
        backgroundSize: `${bgSize}px ${bgSize}px`,
        backgroundPosition: `${posX}px ${posY}px`
    };
}

function renderBoard() {
    const gridEl = document.getElementById('puzzleGrid20');
    const frameEl = document.getElementById('puzzleBoardFrame');
    if (!gridEl || !frameEl) return;

    const boardSizePx = frameEl.clientWidth || 320;
    gridEl.innerHTML = '';
    const fragment = document.createDocumentFragment();

    for (let slotIndex = 0; slotIndex < GRID_DIMENSION * GRID_DIMENSION; slotIndex++) {
        const slot = document.createElement('div');
        slot.className = 'puzzle-tile-slot';
        slot.dataset.slotIndex = String(slotIndex);

        const occupant = boardSlots[slotIndex];
        if (occupant) {
            slot.classList.add('has-piece');
            const bgStyle = getPieceBackgroundStyle(occupant.pieceIndex, boardSizePx);
            slot.style.backgroundImage = bgStyle.backgroundImage;
            slot.style.backgroundSize = bgStyle.backgroundSize;
            slot.style.backgroundPosition = bgStyle.backgroundPosition;

            if (occupant.pieceIndex === slotIndex) {
                slot.classList.add('is-correct');
            }
        }

        if (selectedSource && selectedSource.type === 'board' && selectedSource.index === slotIndex) {
            slot.classList.add('is-selected');
        }

        slot.addEventListener('click', () => handleBoardSlotClick(slotIndex));
        fragment.appendChild(slot);
    }

    gridEl.appendChild(fragment);
    updateMilestones();
}

function renderTray() {
    const trackEl = document.getElementById('puzzleTrayTrack');
    const viewportEl = document.getElementById('puzzleTrayViewport');
    const thumbEl = document.getElementById('puzzleTrayThumb');
    if (!trackEl || !viewportEl) return;

    trackEl.innerHTML = '';
    const pieceSize = 52;
    const gap = 6;
    const stepPx = pieceSize + gap;
    const previewFullBoardPx = pieceSize * GRID_DIMENSION;
    const fragment = document.createDocumentFragment();

    trayPieces.forEach((pieceIndex, trayIdx) => {
        const pieceBtn = document.createElement('button');
        pieceBtn.type = 'button';
        pieceBtn.className = 'puzzle-tray-piece';
        if (selectedSource && selectedSource.type === 'tray' && selectedSource.index === trayIdx) {
            pieceBtn.classList.add('is-selected');
        }

        const bgStyle = getPieceBackgroundStyle(pieceIndex, previewFullBoardPx);
        pieceBtn.style.backgroundImage = bgStyle.backgroundImage;
        pieceBtn.style.backgroundSize = bgStyle.backgroundSize;
        pieceBtn.style.backgroundPosition = bgStyle.backgroundPosition;

        pieceBtn.addEventListener('click', () => handleTrayPieceClick(trayIdx));
        fragment.appendChild(pieceBtn);
    });

    trackEl.appendChild(fragment);

    const visibleCount = Math.max(1, Math.floor((viewportEl.clientWidth + gap) / stepPx));
    const maxScroll = Math.max(0, trayPieces.length - visibleCount);
    trayScrollIndex = Math.max(0, Math.min(maxScroll, trayScrollIndex));
    trackEl.style.transform = `translateX(${-(trayScrollIndex * stepPx)}px)`;

    if (thumbEl) {
        if (maxScroll === 0) {
            thumbEl.style.width = '100%';
            thumbEl.style.transform = 'translateX(0%)';
        } else {
            const thumbWidthPct = 32;
            thumbEl.style.width = `${thumbWidthPct}%`;
            const ratio = trayScrollIndex / maxScroll;
            const maxShiftPct = ((100 - thumbWidthPct) / thumbWidthPct) * 100;
            thumbEl.style.transform = `translateX(${ratio * maxShiftPct}%)`;
        }
    }
}

function handleTrayPieceClick(trayIdx) {
    if (selectedSource && selectedSource.type === 'tray' && selectedSource.index === trayIdx) {
        selectedSource = null;
    } else {
        selectedSource = { type: 'tray', index: trayIdx };
    }
    renderTray();
    renderBoard();
}

function handleBoardSlotClick(slotIndex) {
    if (selectedSource && selectedSource.type === 'tray') {
        const pieceIndex = trayPieces[selectedSource.index];
        if (pieceIndex === undefined) return;

        const existingOccupant = boardSlots[slotIndex];
        boardSlots[slotIndex] = { pieceIndex };
        trayPieces.splice(selectedSource.index, 1);

        if (existingOccupant) {
            trayPieces.push(existingOccupant.pieceIndex);
        }

        selectedSource = null;
        renderTray();
        renderBoard();
        return;
    }

    if (selectedSource && selectedSource.type === 'board') {
        const fromIdx = selectedSource.index;
        if (fromIdx === slotIndex) {
            selectedSource = null;
            renderBoard();
            return;
        }

        const temp = boardSlots[fromIdx];
        boardSlots[fromIdx] = boardSlots[slotIndex];
        boardSlots[slotIndex] = temp;
        selectedSource = null;
        renderBoard();
        return;
    }

    if (boardSlots[slotIndex]) {
        selectedSource = { type: 'board', index: slotIndex };
        renderBoard();
    }
}

function scrollTray(delta) {
    const viewportEl = document.getElementById('puzzleTrayViewport');
    const stepPx = 58;
    const visibleCount = viewportEl ? Math.max(1, Math.floor((viewportEl.clientWidth + 6) / stepPx)) : 4;
    const maxScroll = Math.max(0, trayPieces.length - visibleCount);
    trayScrollIndex = Math.max(0, Math.min(maxScroll, trayScrollIndex + delta));
    renderTray();
}

function shuffleTrayOrBoard() {
    selectedSource = null;
    if (trayPieces.length > 1) {
        trayPieces = shuffleArray(trayPieces);
        trayScrollIndex = 0;
        renderTray();
    } else {
        const unlockedIndices = [];
        const unlockedPieces = [];
        boardSlots.forEach((slot, idx) => {
            if (slot && slot.pieceIndex !== idx) {
                unlockedIndices.push(idx);
                unlockedPieces.push(slot.pieceIndex);
            }
        });
        const shuffled = shuffleArray(unlockedPieces);
        unlockedIndices.forEach((slotIdx, i) => {
            boardSlots[slotIdx] = { pieceIndex: shuffled[i] };
        });
        renderBoard();
    }
}

function placePieceInCorrectSlot(targetPieceIndex) {
    const existingBoardIdx = boardSlots.findIndex((s) => s && s.pieceIndex === targetPieceIndex);
    if (existingBoardIdx !== -1) {
        const displaced = boardSlots[targetPieceIndex];
        boardSlots[targetPieceIndex] = { pieceIndex: targetPieceIndex };
        boardSlots[existingBoardIdx] = displaced;
    } else {
        const trayIdx = trayPieces.indexOf(targetPieceIndex);
        if (trayIdx !== -1) {
            const displaced = boardSlots[targetPieceIndex];
            boardSlots[targetPieceIndex] = { pieceIndex: targetPieceIndex };
            trayPieces.splice(trayIdx, 1);
            if (displaced) {
                trayPieces.push(displaced.pieceIndex);
            }
        }
    }
}

function handleHintClick() {
    if (sessionConfig.coins < HINT_COST) return;
    const unsolvedIndex = boardSlots.findIndex((slot, idx) => !slot || slot.pieceIndex !== idx);
    if (unsolvedIndex === -1) return;

    sessionConfig.coins -= HINT_COST;
    syncCoinsToHost();
    placePieceInCorrectSlot(unsolvedIndex);
    selectedSource = null;
    renderTray();
    renderBoard();
}

function handleRevealClick() {
    for (let i = 0; i < GRID_DIMENSION * GRID_DIMENSION; i++) {
        boardSlots[i] = { pieceIndex: i };
    }
    trayPieces = [];
    selectedSource = null;
    renderTray();
    renderBoard();
}

function buildMilestoneNodes() {
    const trackEl = document.getElementById('puzzleMilestoneTrack');
    if (!trackEl) return;

    const existingRail = trackEl.querySelector('.puzzle-track-rail');
    trackEl.innerHTML = '';
    if (existingRail) {
        trackEl.appendChild(existingRail);
    }

    MILESTONE_REWARDS.forEach((amount) => {
        const step = document.createElement('div');
        step.className = 'puzzle-milestone-step';

        const node = document.createElement('div');
        node.className = 'puzzle-milestone-node';
        node.innerHTML = `
            <svg viewBox="0 0 24 24" aria-hidden="true">
                <polyline points="5 13 10 18 19 6"/>
            </svg>
        `;

        const labelRow = document.createElement('div');
        labelRow.className = 'puzzle-milestone-label-row';
        labelRow.innerHTML = `<span class="puzzle-mini-coin"></span><span>${amount}</span>`;

        step.appendChild(node);
        step.appendChild(labelRow);
        trackEl.appendChild(step);
    });
}

function initPuzzleSession(config) {
    sessionConfig = {
        gridSize: GRID_DIMENSION,
        submode: config.submode === 'arrange' ? 'arrange' : 'rebuild',
        photoUrl: config.photoUrl || null,
        coins: typeof config.coins === 'number' ? config.coins : sessionConfig.coins,
        soundEnabled: typeof config.soundEnabled === 'boolean' ? config.soundEnabled : true
    };

    activeImageSource = sessionConfig.photoUrl || createDefaultSceneryDataUrl();
    const totalTiles = GRID_DIMENSION * GRID_DIMENSION;
    const allIndices = Array.from({ length: totalTiles }, (_, i) => i);

    walletCoins = 0;
    milestonesClaimed = MILESTONE_REWARDS.map(() => false);
    selectedSource = null;
    trayScrollIndex = 0;

    if (sessionConfig.submode === 'arrange') {
        const scrambled = shuffleArray(allIndices);
        boardSlots = scrambled.map((pieceIndex) => ({ pieceIndex }));
        trayPieces = [];
    } else {
        boardSlots = Array.from({ length: totalTiles }, () => null);
        trayPieces = shuffleArray(allIndices);
    }

    syncCoinsToHost();
    buildMilestoneNodes();
    renderTray();
    renderBoard();
}

export function openTwentyByTwentyGameplay(options = {}, hostCallbacks = {}) {
    callbacks = {
        onCoinsChange: hostCallbacks.onCoinsChange || null,
        onExitToMyPhoto: hostCallbacks.onExitToMyPhoto || null
    };

    const puzzleLayer = document.getElementById('puzzleBoardUi');
    if (!puzzleLayer) return;

    puzzleLayer.classList.add('active');
    requestAnimationFrame(() => {
        initPuzzleSession(options);
    });
}

export function closeTwentyByTwentyGameplay() {
    const puzzleLayer = document.getElementById('puzzleBoardUi');
    if (puzzleLayer) {
        puzzleLayer.classList.remove('active');
    }
    if (typeof callbacks.onExitToMyPhoto === 'function') {
        callbacks.onExitToMyPhoto(sessionConfig.coins);
    }
}

export function updateGameplayCoins(newCoins) {
    sessionConfig.coins = newCoins;
    const coinEl = document.getElementById('puzzleCoinCount');
    if (coinEl) {
        coinEl.textContent = sessionConfig.coins.toLocaleString();
    }
}

function bindPuzzleEvents() {
    const homeBtn = document.getElementById('puzzleHomeBtn');
    const prevBtn = document.getElementById('puzzleTrayPrevBtn');
    const nextBtn = document.getElementById('puzzleTrayNextBtn');
    const shuffleBtn = document.getElementById('puzzleShuffleBtn');
    const hintBtn = document.getElementById('puzzleHintBtn');
    const revealBtn = document.getElementById('puzzleRevealBtn');

    if (homeBtn) homeBtn.addEventListener('click', closeTwentyByTwentyGameplay);
    if (prevBtn) prevBtn.addEventListener('click', () => scrollTray(-4));
    if (nextBtn) nextBtn.addEventListener('click', () => scrollTray(4));
    if (shuffleBtn) shuffleBtn.addEventListener('click', shuffleTrayOrBoard);
    if (hintBtn) hintBtn.addEventListener('click', handleHintClick);
    if (revealBtn) revealBtn.addEventListener('click', handleRevealClick);

    window.addEventListener('resize', () => {
        const puzzleLayer = document.getElementById('puzzleBoardUi');
        if (puzzleLayer && puzzleLayer.classList.contains('active')) {
            renderBoard();
            renderTray();
        }
    });
}

bindPuzzleEvents();
