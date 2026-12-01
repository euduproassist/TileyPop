// Index 0 = 0% (0 coins), 1 = 20% (20 coins), 2 = 40% (30 coins),
// 3 = 60% (50 coins), 4 = 80% (75 coins), 5 = 100% (150 coins)
const MILESTONES = [
    { percent: 0, coins: 0 },
    { percent: 20, coins: 20 },
    { percent: 40, coins: 30 },
    { percent: 60, coins: 50 },
    { percent: 80, coins: 75 },
    { percent: 100, coins: 150 }
];

const CHECK_SVG = `
    <svg viewBox="0 0 24 24" aria-hidden="true">
        <polyline points="5 13 10 18 19 6"/>
    </svg>
`;

// Normalized [0..1] polygon vertices dividing the square window into fractured glass shards
const SHATTERED_GLASS_POLYGONS = [
    // Top fractured glass shards
    [[0.00, 0.00], [0.28, 0.00], [0.22, 0.19], [0.00, 0.24]],
    [[0.28, 0.00], [0.54, 0.00], [0.46, 0.17], [0.22, 0.19]],
    [[0.54, 0.00], [0.79, 0.00], [0.68, 0.21], [0.46, 0.17]],
    [[0.79, 0.00], [1.00, 0.00], [1.00, 0.22], [0.68, 0.21]],

    // Upper-mid panes
    [[0.00, 0.24], [0.22, 0.19], [0.29, 0.41], [0.00, 0.45]],
    [[0.22, 0.19], [0.46, 0.17], [0.51, 0.39], [0.29, 0.41]],
    [[0.46, 0.17], [0.68, 0.21], [0.73, 0.42], [0.51, 0.39]],
    [[0.68, 0.21], [1.00, 0.22], [1.00, 0.46], [0.73, 0.42]],

    // Center & lower-mid angled shards
    [[0.00, 0.45], [0.29, 0.41], [0.24, 0.68], [0.00, 0.72]],
    [[0.29, 0.41], [0.51, 0.39], [0.48, 0.66], [0.24, 0.68]],
    [[0.51, 0.39], [0.73, 0.42], [0.77, 0.67], [0.48, 0.66]],
    [[0.73, 0.42], [1.00, 0.46], [1.00, 0.73], [0.77, 0.67]],

    // Bottom fractured glass shards
    [[0.00, 0.72], [0.24, 0.68], [0.31, 1.00], [0.00, 1.00]],
    [[0.24, 0.68], [0.48, 0.66], [0.56, 1.00], [0.31, 1.00]],
    [[0.48, 0.66], [0.77, 0.67], [0.82, 1.00], [0.56, 1.00]],
    [[0.77, 0.67], [1.00, 0.73], [1.00, 1.00], [0.82, 1.00]]
];

let activeSession = {
    gridSize: 9,
    submode: 'rebuild',
    photoDataUrl: null,
    coins: 250
};

let roundState = {
    totalShards: SHATTERED_GLASS_POLYGONS.length,
    placedShardsBySlot: new Map(), // slotIndex -> shardObj
    lockedSlotIndices: new Set(),
    walletCoins: 0,
    reachedMilestoneIndex: 0,
    completed100Percent: false
};

let dragState = null;
let onReturnToMyPhotoCallback = null;
let onCoinsUpdatedCallback = null;
let gameplayEventsBound = false;

function updateGameplayCoinDisplay() {
    const coinEl = document.getElementById('gpCoinValue');
    if (coinEl) {
        coinEl.textContent = activeSession.coins.toLocaleString();
    }
}

function updateWalletDisplay() {
    const walletEl = document.getElementById('gpWalletValue');
    if (walletEl) {
        walletEl.textContent = roundState.walletCoins.toLocaleString();
    }
}

function syncTrayScrollbar() {
    const scrollEl = document.getElementById('gpTrayPiecesContainer');
    const trackEl = scrollEl ? scrollEl.closest('.gp-tray-card')?.querySelector('.gp-tray-scrollbar-track') : null;
    const thumbEl = document.getElementById('gpTrayScrollThumb');

    if (!scrollEl || !trackEl || !thumbEl) return;

    const clientW = scrollEl.clientWidth;
    const scrollW = scrollEl.scrollWidth;
    const trackW = trackEl.clientWidth;

    if (trackW <= 0 || scrollW <= clientW) {
        thumbEl.style.width = '100%';
        thumbEl.style.transform = 'translateX(0px)';
        return;
    }

    const visibleRatio = clientW / scrollW;
    const minThumbW = Math.min(24, trackW);
    const thumbW = Math.max(minThumbW, Math.round(trackW * visibleRatio));
    const maxScroll = scrollW - clientW;
    const maxThumbTravel = Math.max(0, trackW - thumbW);
    const progress = maxScroll > 0 ? Math.min(1, Math.max(0, scrollEl.scrollLeft / maxScroll)) : 0;
    const offsetX = progress * maxThumbTravel;

    thumbEl.style.width = thumbW + 'px';
    thumbEl.style.transform = `translateX(${offsetX}px)`;
}

function clearBoardShards() {
    const boardFrame = document.getElementById('gpBoardFrame');
    if (!boardFrame) return;
    boardFrame.replaceChildren();
}

function resetRoundState() {
    roundState = {
        totalShards: SHATTERED_GLASS_POLYGONS.length,
        placedShardsBySlot: new Map(),
        lockedSlotIndices: new Set(),
        walletCoins: 0,
        reachedMilestoneIndex: 0,
        completed100Percent: false
    };
    updateWalletDisplay();
    renderMilestoneBar(0);
}

function countCorrectPlacedShards() {
    let correctCount = 0;
    const correctSlotIndices = [];

    roundState.placedShardsBySlot.forEach((shard, slotIdx) => {
        if (shard.shardIndex === slotIdx) {
            correctCount += 1;
            correctSlotIndices.push(slotIdx);
        }
    });

    return { correctCount, correctSlotIndices };
}

function renderMilestoneBar(targetIndex) {
    const activeLine = document.querySelector('#activeGameplayUi .gp-track-line-active');
    const nodes = Array.from(document.querySelectorAll('#activeGameplayUi .gp-node'));

    if (!activeLine || nodes.length !== MILESTONES.length) return;

    nodes.forEach((node, idx) => {
        const isDone = idx <= targetIndex;
        node.classList.toggle('completed', isDone);
        node.innerHTML = isDone ? CHECK_SVG : '';
    });

    const firstCenter = nodes[0].offsetLeft + nodes[0].offsetWidth / 2;
    const lastCenter = nodes[nodes.length - 1].offsetLeft + nodes[nodes.length - 1].offsetWidth / 2;
    const totalSpanPx = Math.max(0, lastCenter - firstCenter);
    const progressRatio = targetIndex / (nodes.length - 1);

    activeLine.style.transition = 'width 0.45s cubic-bezier(0.22, 1, 0.36, 1)';
    activeLine.style.width = `${Math.round(totalSpanPx * progressRatio)}px`;
}

function evaluateMilestonesAndLocks() {
    const { correctCount, correctSlotIndices } = countCorrectPlacedShards();
    const accuracyPercent = (correctCount / roundState.totalShards) * 100;

    let highestReached = 0;
    for (let i = 0; i < MILESTONES.length; i++) {
        if (accuracyPercent >= MILESTONES[i].percent) {
            highestReached = i;
        }
    }

    if (highestReached > roundState.reachedMilestoneIndex) {
        let addedWalletCoins = 0;
        for (let m = roundState.reachedMilestoneIndex + 1; m <= highestReached; m++) {
            addedWalletCoins += MILESTONES[m].coins;
        }
        roundState.reachedMilestoneIndex = highestReached;
        roundState.walletCoins += addedWalletCoins;
        updateWalletDisplay();

        correctSlotIndices.forEach((slotIdx) => {
            roundState.lockedSlotIndices.add(slotIdx);
        });
    }

    renderMilestoneBar(roundState.reachedMilestoneIndex);

    // Move wallet coins to top-left total coins only after getting 100% of shards in their right place
    if (correctCount === roundState.totalShards && !roundState.completed100Percent) {
        roundState.completed100Percent = true;
        if (roundState.walletCoins > 0) {
            activeSession.coins += roundState.walletCoins;
            roundState.walletCoins = 0;
            updateWalletDisplay();
            updateGameplayCoinDisplay();
            if (typeof onCoinsUpdatedCallback === 'function') {
                onCoinsUpdatedCallback(activeSession.coins);
            }
        }
    }
}

function buildShatteredShards(photoDataUrl, onReady) {
    const img = new Image();
    img.onload = function () {
        const boardSizePx = 360;
        const sourceSide = Math.min(img.naturalWidth, img.naturalHeight);
        const offsetX = (img.naturalWidth - sourceSide) / 2;
        const offsetY = (img.naturalHeight - sourceSide) / 2;

        const baseCanvas = document.createElement('canvas');
        baseCanvas.width = boardSizePx;
        baseCanvas.height = boardSizePx;
        const baseCtx = baseCanvas.getContext('2d');
        baseCtx.drawImage(img, offsetX, offsetY, sourceSide, sourceSide, 0, 0, boardSizePx, boardSizePx);

        const shards = SHATTERED_GLASS_POLYGONS.map((poly, shardIndex) => {
            const pts = poly.map(([nx, ny]) => ({
                x: nx * boardSizePx,
                y: ny * boardSizePx
            }));

            const minX = Math.min(...pts.map((p) => p.x));
            const maxX = Math.max(...pts.map((p) => p.x));
            const minY = Math.min(...pts.map((p) => p.y));
            const maxY = Math.max(...pts.map((p) => p.y));

            const pad = 2;
            const cropX = Math.max(0, Math.floor(minX - pad));
            const cropY = Math.max(0, Math.floor(minY - pad));
            const cropW = Math.max(12, Math.ceil(maxX - minX + pad * 2));
            const cropH = Math.max(12, Math.ceil(maxY - minY + pad * 2));

            const shardCanvas = document.createElement('canvas');
            shardCanvas.width = cropW;
            shardCanvas.height = cropH;
            const sCtx = shardCanvas.getContext('2d');

            sCtx.save();
            sCtx.beginPath();
            pts.forEach((pt, idx) => {
                const lx = pt.x - cropX;
                const ly = pt.y - cropY;
                if (idx === 0) sCtx.moveTo(lx, ly);
                else sCtx.lineTo(lx, ly);
            });
            sCtx.closePath();
            sCtx.clip();
            sCtx.drawImage(baseCanvas, -cropX, -cropY);
            sCtx.restore();

            // Crisp glass-shard fracture edge highlight
            sCtx.save();
            sCtx.beginPath();
            pts.forEach((pt, idx) => {
                const lx = pt.x - cropX;
                const ly = pt.y - cropY;
                if (idx === 0) sCtx.moveTo(lx, ly);
                else sCtx.lineTo(lx, ly);
            });
            sCtx.closePath();
            sCtx.lineWidth = 2.2;
            sCtx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
            sCtx.stroke();
            sCtx.restore();

            const clipPercentStr = poly
                .map(([nx, ny]) => `${(nx * 100).toFixed(2)}% ${(ny * 100).toFixed(2)}%`)
                .join(', ');

            return {
                shardIndex,
                poly,
                clipPath: `polygon(${clipPercentStr})`,
                dataUrl: shardCanvas.toDataURL('image/png'),
                widthPx: cropW,
                heightPx: cropH
            };
        });

        onReady(shards);
    };
    img.src = photoDataUrl;
}

function createTrayShardElement(shard) {
    const el = document.createElement('img');
    el.className = 'gp-piece-fragment';
    el.src = shard.dataUrl;
    el.alt = `Glass Shard ${shard.shardIndex + 1}`;
    el.draggable = false;
    el.dataset.shardIndex = String(shard.shardIndex);
    attachDragStartListener(el, 'tray', shard);
    return el;
}

function createBoardShardElement(shard, slotIndex) {
    const el = document.createElement('div');
    el.className = 'gp-board-shard';
    el.dataset.shardIndex = String(shard.shardIndex);
    el.dataset.slotIndex = String(slotIndex);
    el.style.backgroundImage = `url("${shard.dataUrl}")`;
    el.style.clipPath = shard.clipPath;
    el.style.webkitClipPath = shard.clipPath;
    attachDragStartListener(el, 'board', shard);
    return el;
}

function renderPlacedShardsOnBoard() {
    const boardFrame = document.getElementById('gpBoardFrame');
    if (!boardFrame) return;

    boardFrame.replaceChildren();

    roundState.placedShardsBySlot.forEach((shard, slotIndex) => {
        const shardEl = createBoardShardElement(shard, slotIndex);
        boardFrame.appendChild(shardEl);
    });
}

function populateShatteredShardsIntoTray(photoDataUrl) {
    const trayContainer = document.getElementById('gpTrayPiecesContainer');
    if (!trayContainer) return;

    trayContainer.replaceChildren();
    clearBoardShards();
    resetRoundState();

    buildShatteredShards(photoDataUrl, (shards) => {
        shards.forEach((shard) => {
            trayContainer.appendChild(createTrayShardElement(shard));
        });
        requestAnimationFrame(syncTrayScrollbar);
    });
}

function getExactBoardSizePx() {
    const boardFrame = document.getElementById('gpBoardFrame');
    if (!boardFrame) return 360;
    const rect = boardFrame.getBoundingClientRect();
    return rect.width > 0 ? rect.width : 360;
}

function isPointInPolygon(nx, ny, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i][0];
        const yi = poly[i][1];
        const xj = poly[j][0];
        const yj = poly[j][1];
        const intersect =
            yi > ny !== yj > ny &&
            nx < ((xj - xi) * (ny - yi)) / (yj - yi + 1e-9) + xi;
        if (intersect) inside = !inside;
    }
    return inside;
}

function getShardSlotAtPoint(clientX, clientY) {
    const boardFrame = document.getElementById('gpBoardFrame');
    if (!boardFrame) return -1;
    const rect = boardFrame.getBoundingClientRect();
    if (
        clientX < rect.left ||
        clientX >= rect.right ||
        clientY < rect.top ||
        clientY >= rect.bottom
    ) {
        return -1;
    }

    const nx = (clientX - rect.left) / rect.width;
    const ny = (clientY - rect.top) / rect.height;

    for (let i = 0; i < SHATTERED_GLASS_POLYGONS.length; i++) {
        if (isPointInPolygon(nx, ny, SHATTERED_GLASS_POLYGONS[i])) {
            return i;
        }
    }
    return -1;
}

function isPointInsideTray(clientX, clientY) {
    const trayCard = document.getElementById('gpTrayCard');
    if (!trayCard || trayCard.offsetParent === null) return false;
    const rect = trayCard.getBoundingClientRect();
    return (
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom
    );
}

function getGhostDimensions(shard, boardSizePx) {
    const aspect = shard.widthPx / Math.max(1, shard.heightPx);
    const maxGhostDim = Math.round(boardSizePx * 0.42);
    let ghostW = maxGhostDim;
    let ghostH = Math.round(maxGhostDim / aspect);
    if (ghostH > maxGhostDim) {
        ghostH = maxGhostDim;
        ghostW = Math.round(maxGhostDim * aspect);
    }
    return {
        ghostW: Math.max(44, ghostW),
        ghostH: Math.max(44, ghostH)
    };
}

function createFloatingShardGhost(shard, boardSizePx, clientX, clientY) {
    const { ghostW, ghostH } = getGhostDimensions(shard, boardSizePx);
    const ghost = document.createElement('img');
    ghost.id = 'gpActiveDragGhost';
    ghost.src = shard.dataUrl;
    ghost.alt = '';
    ghost.style.position = 'fixed';
    ghost.style.left = `${Math.round(clientX - ghostW / 2)}px`;
    ghost.style.top = `${Math.round(clientY - ghostH / 2)}px`;
    ghost.style.width = `${ghostW}px`;
    ghost.style.height = `${ghostH}px`;
    ghost.style.objectFit = 'contain';
    ghost.style.transform = 'none';
    ghost.style.filter = 'drop-shadow(0 8px 16px rgba(12, 52, 128, 0.34))';
    ghost.style.pointerEvents = 'none';
    ghost.style.zIndex = '9999';
    document.body.appendChild(ghost);
    return ghost;
}

function moveFloatingShardGhost(ghost, ghostW, ghostH, clientX, clientY) {
    if (!ghost) return;
    ghost.style.left = `${Math.round(clientX - ghostW / 2)}px`;
    ghost.style.top = `${Math.round(clientY - ghostH / 2)}px`;
}

function removeFloatingShardGhost() {
    const existing = document.getElementById('gpActiveDragGhost');
    if (existing) existing.remove();
}

function attachDragStartListener(el, sourceType, shard) {
    el.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;

        if (sourceType === 'board') {
            const slotIdx = Number(el.dataset.slotIndex);
            if (roundState.lockedSlotIndices.has(slotIdx)) {
                return;
            }
        }

        e.preventDefault();

        const boardSizePx = getExactBoardSizePx();
        const { ghostW, ghostH } = getGhostDimensions(shard, boardSizePx);
        const sourceSlotIndex = sourceType === 'board' ? Number(el.dataset.slotIndex) : null;

        if (sourceType === 'board') {
            el.style.visibility = 'hidden';
        } else {
            el.style.opacity = '0.35';
        }

        const ghost = createFloatingShardGhost(shard, boardSizePx, e.clientX, e.clientY);

        dragState = {
            pointerId: e.pointerId,
            sourceType,
            sourceElement: el,
            sourceSlotIndex,
            shard,
            ghostW,
            ghostH,
            ghost
        };
    });
}

function handleGlobalPointerMove(e) {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    moveFloatingShardGhost(dragState.ghost, dragState.ghostW, dragState.ghostH, e.clientX, e.clientY);
}

function finishDragDrop(clientX, clientY) {
    if (!dragState) return;

    const {
        sourceType,
        sourceElement,
        sourceSlotIndex,
        shard
    } = dragState;

    removeFloatingShardGhost();

    const trayContainer = document.getElementById('gpTrayPiecesContainer');
    const targetSlotIndex = getShardSlotAtPoint(clientX, clientY);
    const droppedOnTray = isPointInsideTray(clientX, clientY);

    let stateChanged = false;

    if (targetSlotIndex !== -1) {
        const targetIsLocked = roundState.lockedSlotIndices.has(targetSlotIndex);
        const existingTargetShard = roundState.placedShardsBySlot.get(targetSlotIndex) || null;

        if (sourceType === 'board') {
            if (targetSlotIndex === sourceSlotIndex || targetIsLocked) {
                sourceElement.style.visibility = 'visible';
            } else if (!existingTargetShard) {
                roundState.placedShardsBySlot.delete(sourceSlotIndex);
                roundState.placedShardsBySlot.set(targetSlotIndex, shard);
                renderPlacedShardsOnBoard();
                stateChanged = true;
            } else {
                // Swap positions between the two board shards
                roundState.placedShardsBySlot.set(targetSlotIndex, shard);
                roundState.placedShardsBySlot.set(sourceSlotIndex, existingTargetShard);
                renderPlacedShardsOnBoard();
                stateChanged = true;
            }
        } else if (sourceType === 'tray') {
            if (targetIsLocked) {
                sourceElement.style.opacity = '1';
            } else if (!existingTargetShard) {
                roundState.placedShardsBySlot.set(targetSlotIndex, shard);
                sourceElement.remove();
                renderPlacedShardsOnBoard();
                stateChanged = true;
                requestAnimationFrame(syncTrayScrollbar);
            } else if (trayContainer) {
                // Swap: occupied slot shard returns to bottom tray, dragged shard takes slot
                roundState.placedShardsBySlot.set(targetSlotIndex, shard);
                const returnedTrayShard = createTrayShardElement(existingTargetShard);
                trayContainer.insertBefore(returnedTrayShard, sourceElement);
                sourceElement.remove();
                renderPlacedShardsOnBoard();
                stateChanged = true;
                requestAnimationFrame(syncTrayScrollbar);
            }
        }
    } else if (sourceType === 'board' && droppedOnTray && trayContainer) {
        roundState.placedShardsBySlot.delete(sourceSlotIndex);
        trayContainer.appendChild(createTrayShardElement(shard));
        sourceElement.remove();
        renderPlacedShardsOnBoard();
        stateChanged = true;
        requestAnimationFrame(syncTrayScrollbar);
    } else {
        if (sourceType === 'board') {
            sourceElement.style.visibility = 'visible';
        } else {
            sourceElement.style.opacity = '1';
        }
    }

    dragState = null;

    if (stateChanged) {
        evaluateMilestonesAndLocks();
    }
}

function handleGlobalPointerUp(e) {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    finishDragDrop(e.clientX, e.clientY);
}

function handleGlobalPointerCancel(e) {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    finishDragDrop(-9999, -9999);
}

function bindGameplayEvents() {
    if (gameplayEventsBound) return;
    gameplayEventsBound = true;

    const homeBtn = document.getElementById('gpHomeBtn');
    if (homeBtn) {
        homeBtn.addEventListener('click', () => {
            closeGameplayToMyPhoto();
        });
    }

    const trayScrollEl = document.getElementById('gpTrayPiecesContainer');
    if (trayScrollEl) {
        trayScrollEl.addEventListener('scroll', syncTrayScrollbar, { passive: true });
    }

    window.addEventListener('resize', syncTrayScrollbar, { passive: true });
    window.addEventListener('pointermove', handleGlobalPointerMove, { passive: false });
    window.addEventListener('pointerup', handleGlobalPointerUp, { passive: false });
    window.addEventListener('pointercancel', handleGlobalPointerCancel, { passive: false });
}

export function setGameplayReturnHandler(handler) {
    onReturnToMyPhotoCallback = handler;
}

export function setGameplayCoinsHandler(handler) {
    onCoinsUpdatedCallback = handler;
}

export function syncAndOpenGameplay(sessionData) {
    activeSession = {
        gridSize: sessionData.gridSize,
        submode: 'rebuild',
        photoDataUrl: sessionData.photoDataUrl,
        coins: typeof sessionData.coins === 'number' ? sessionData.coins : activeSession.coins
    };

    const gameplayContainer = document.getElementById('activeGameplayUi');
    const myPhotoUi = document.getElementById('myPhotoUi');
    const gameplayBg = document.getElementById('screenGameplayBg');

    if (!gameplayContainer) return;

    bindGameplayEvents();
    updateGameplayCoinDisplay();
    resetRoundState();

    if (activeSession.photoDataUrl) {
        populateShatteredShardsIntoTray(activeSession.photoDataUrl);
    }

    if (myPhotoUi) {
        myPhotoUi.classList.remove('active');
    }
    if (gameplayBg) {
        gameplayBg.classList.add('active');
    }
    gameplayContainer.classList.add('active');
}

export function closeGameplayToMyPhoto() {
    removeFloatingShardGhost();
    dragState = null;

    const gameplayContainer = document.getElementById('activeGameplayUi');
    const myPhotoUi = document.getElementById('myPhotoUi');
    const gameplayBg = document.getElementById('screenGameplayBg');

    if (gameplayContainer) {
        gameplayContainer.classList.remove('active');
    }
    if (gameplayBg) {
        gameplayBg.classList.add('active');
    }
    if (myPhotoUi) {
        myPhotoUi.classList.add('active');
    }

    if (typeof onReturnToMyPhotoCallback === 'function') {
        onReturnToMyPhotoCallback();
    }
}
