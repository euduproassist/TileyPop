const GRID_SIZE = 9;
const TOTAL_TILES = GRID_SIZE * GRID_SIZE;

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

let activeSession = {
    gridSize: 9,
    submode: 'rebuild',
    photoDataUrl: null,
    coins: 250
};

let roundState = {
    walletCoins: 0,
    reachedMilestoneIndex: 0,
    lockedTileIndices: new Set(),
    completed100Percent: false,
    boardRect: null,
    cellSizePx: 42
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

function clearBoardFragments() {
    const boardFrame = document.getElementById('gpBoardFrame');
    if (!boardFrame) return;
    boardFrame.querySelectorAll('.gp-board-cell').forEach((cell) => {
        cell.replaceChildren();
    });
}

function countCorrectBoardTiles() {
    const boardFrame = document.getElementById('gpBoardFrame');
    if (!boardFrame) return { correctCount: 0, correctTileIndices: [] };

    const cells = boardFrame.querySelectorAll('.gp-board-cell');
    let correctCount = 0;
    const correctTileIndices = [];

    cells.forEach((cell, tileIndex) => {
        const piece = cell.querySelector('.gp-board-tile-piece');
        if (!piece) return;
        const fragIdx = Number(piece.dataset.fragmentIndex);
        if (fragIdx === tileIndex) {
            correctCount += 1;
            correctTileIndices.push(tileIndex);
        }
    });

    return { correctCount, correctTileIndices };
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
    const { correctCount, correctTileIndices } = countCorrectBoardTiles();
    const accuracyPercent = (correctCount / TOTAL_TILES) * 100;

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

        // Lock tiles currently in their right spot once a milestone tick occurs
        correctTileIndices.forEach((tileIdx) => {
            roundState.lockedTileIndices.add(tileIdx);
        });
        syncLockedVisuals();
    }

    renderMilestoneBar(roundState.reachedMilestoneIndex);

    // Move wallet coins into top-left total coins only after reaching 100% correct tiles
    if (correctCount === TOTAL_TILES && !roundState.completed100Percent) {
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

function syncLockedVisuals() {
    const boardFrame = document.getElementById('gpBoardFrame');
    if (!boardFrame) return;
    const cells = boardFrame.querySelectorAll('.gp-board-cell');
    cells.forEach((cell, idx) => {
        const piece = cell.querySelector('.gp-board-tile-piece');
        if (piece) {
            piece.dataset.locked = roundState.lockedTileIndices.has(idx) ? 'true' : 'false';
        }
    });
}

function resetRoundState() {
    roundState = {
        walletCoins: 0,
        reachedMilestoneIndex: 0,
        lockedTileIndices: new Set(),
        completed100Percent: false,
        boardRect: null,
        cellSizePx: 42
    };
    updateWalletDisplay();
    renderMilestoneBar(0);
}

function buildDerangedIndices(totalCount) {
    const indices = Array.from({ length: totalCount }, (_, i) => i);
    if (totalCount <= 1) return indices;

    for (let i = indices.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const temp = indices[i];
        indices[i] = indices[j];
        indices[j] = temp;
    }

    for (let i = 0; i < indices.length; i++) {
        if (indices[i] === i) {
            const swapWith = (i + 1) % indices.length;
            const temp = indices[i];
            indices[i] = indices[swapWith];
            indices[swapWith] = temp;
        }
    }

    return indices;
}

function createBoardPieceElement(frag) {
    const tileEl = document.createElement('div');
    tileEl.className = 'gp-board-tile-piece';
    tileEl.dataset.fragmentIndex = String(frag.index);
    tileEl.dataset.originRow = String(frag.row);
    tileEl.dataset.originCol = String(frag.col);
    tileEl.dataset.dataUrl = frag.dataUrl;
    tileEl.dataset.locked = 'false';
    tileEl.style.backgroundImage = `url("${frag.dataUrl}")`;
    tileEl.style.backgroundSize = '100% 100%';
    tileEl.style.backgroundPosition = 'center';
    attachDragStartListener(tileEl, 'board');
    return tileEl;
}

function createTrayPieceElement(frag) {
    const pieceEl = document.createElement('div');
    pieceEl.className = 'gp-piece-fragment';
    pieceEl.dataset.fragmentIndex = String(frag.index);
    pieceEl.dataset.row = String(frag.row);
    pieceEl.dataset.col = String(frag.col);
    pieceEl.dataset.dataUrl = frag.dataUrl;
    pieceEl.style.backgroundImage = `url("${frag.dataUrl}")`;
    pieceEl.style.backgroundSize = '100% 100%';
    attachDragStartListener(pieceEl, 'tray');
    return pieceEl;
}

function cropPhotoIntoFragments(photoDataUrl, pieceSizePx, onReady) {
    const img = new Image();
    img.onload = function () {
        const sourceSide = Math.min(img.naturalWidth, img.naturalHeight);
        const offsetX = (img.naturalWidth - sourceSide) / 2;
        const offsetY = (img.naturalHeight - sourceSide) / 2;
        const cellSourceSize = sourceSide / GRID_SIZE;

        const cropCanvas = document.createElement('canvas');
        cropCanvas.width = pieceSizePx;
        cropCanvas.height = pieceSizePx;
        const ctx = cropCanvas.getContext('2d');

        const fragments = [];
        for (let row = 0; row < GRID_SIZE; row++) {
            for (let col = 0; col < GRID_SIZE; col++) {
                const index = row * GRID_SIZE + col;
                ctx.clearRect(0, 0, pieceSizePx, pieceSizePx);
                ctx.drawImage(
                    img,
                    offsetX + col * cellSourceSize,
                    offsetY + row * cellSourceSize,
                    cellSourceSize,
                    cellSourceSize,
                    0,
                    0,
                    pieceSizePx,
                    pieceSizePx
                );

                fragments.push({
                    index,
                    row,
                    col,
                    dataUrl: cropCanvas.toDataURL('image/png')
                });
            }
        }

        onReady(fragments);
    };
    img.src = photoDataUrl;
}

function populateRearrangedFragmentsIntoBoard(photoDataUrl) {
    const boardFrame = document.getElementById('gpBoardFrame');
    if (!boardFrame) return;

    clearBoardFragments();
    resetRoundState();

    cropPhotoIntoFragments(photoDataUrl, 64, (fragments) => {
        const derangedOrder = buildDerangedIndices(fragments.length);
        const cells = boardFrame.querySelectorAll('.gp-board-cell');

        cells.forEach((cell, tileIndex) => {
            const frag = fragments[derangedOrder[tileIndex]];
            const tileEl = createBoardPieceElement(frag);
            tileEl.dataset.tileIndex = String(tileIndex);
            cell.appendChild(tileEl);
        });

        evaluateMilestonesAndLocks();
    });
}

function populateSquareFragmentsIntoTray(photoDataUrl) {
    const trayContainer = document.getElementById('gpTrayPiecesContainer');
    if (!trayContainer) return;

    trayContainer.replaceChildren();
    resetRoundState();

    cropPhotoIntoFragments(photoDataUrl, 46, (fragments) => {
        fragments.forEach((frag) => {
            trayContainer.appendChild(createTrayPieceElement(frag));
        });
        requestAnimationFrame(syncTrayScrollbar);
    });
}

function getExactBoardTileSize() {
    const boardFrame = document.getElementById('gpBoardFrame');
    if (!boardFrame) return 42;
    const firstCell = boardFrame.querySelector('.gp-board-cell');
    if (firstCell) {
        const rect = firstCell.getBoundingClientRect();
        if (rect.width > 0) return rect.width;
    }
    const frameRect = boardFrame.getBoundingClientRect();
    return frameRect.width > 0 ? frameRect.width / GRID_SIZE : 42;
}

function getBoardCellIndexAtPoint(clientX, clientY) {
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
    const col = Math.floor(((clientX - rect.left) / rect.width) * GRID_SIZE);
    const row = Math.floor(((clientY - rect.top) / rect.height) * GRID_SIZE);
    if (row < 0 || row >= GRID_SIZE || col < 0 || col >= GRID_SIZE) return -1;
    return row * GRID_SIZE + col;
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

function createFloatingDragGhost(fragData, sizePx, clientX, clientY) {
    const ghost = document.createElement('div');
    ghost.id = 'gpActiveDragGhost';
    ghost.style.position = 'fixed';
    ghost.style.left = `${Math.round(clientX - sizePx / 2)}px`;
    ghost.style.top = `${Math.round(clientY - sizePx / 2)}px`;
    ghost.style.width = `${sizePx}px`;
    ghost.style.height = `${sizePx}px`;
    ghost.style.minWidth = `${sizePx}px`;
    ghost.style.minHeight = `${sizePx}px`;
    ghost.style.maxWidth = `${sizePx}px`;
    ghost.style.maxHeight = `${sizePx}px`;
    ghost.style.transform = 'none';
    ghost.style.borderRadius = '4px';
    ghost.style.border = '1.5px solid #ffffff';
    ghost.style.boxShadow = '0 8px 18px rgba(12, 52, 128, 0.28)';
    ghost.style.backgroundImage = `url("${fragData.dataUrl}")`;
    ghost.style.backgroundSize = '100% 100%';
    ghost.style.backgroundPosition = 'center';
    ghost.style.backgroundRepeat = 'no-repeat';
    ghost.style.pointerEvents = 'none';
    ghost.style.zIndex = '9999';
    document.body.appendChild(ghost);
    return ghost;
}

function moveFloatingDragGhost(ghost, sizePx, clientX, clientY) {
    if (!ghost) return;
    ghost.style.left = `${Math.round(clientX - sizePx / 2)}px`;
    ghost.style.top = `${Math.round(clientY - sizePx / 2)}px`;
}

function removeFloatingDragGhost() {
    const existing = document.getElementById('gpActiveDragGhost');
    if (existing) existing.remove();
}

function attachDragStartListener(el, sourceType) {
    el.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;

        if (sourceType === 'board') {
            const parentCell = el.closest('.gp-board-cell');
            const tileIdx = parentCell ? Number(parentCell.dataset.cell) : -1;
            if (roundState.lockedTileIndices.has(tileIdx)) {
                return;
            }
        }

        e.preventDefault();

        const tileSizePx = getExactBoardTileSize();
        const fragData = {
            index: Number(el.dataset.fragmentIndex),
            row: Number(el.dataset.row ?? el.dataset.originRow),
            col: Number(el.dataset.col ?? el.dataset.originCol),
            dataUrl: el.dataset.dataUrl
        };

        const sourceCell = sourceType === 'board' ? el.closest('.gp-board-cell') : null;
        const sourceTileIndex = sourceCell ? Number(sourceCell.dataset.cell) : null;

        if (sourceType === 'board') {
            el.style.visibility = 'hidden';
        } else {
            el.style.opacity = '0.35';
        }

        const ghost = createFloatingDragGhost(fragData, tileSizePx, e.clientX, e.clientY);

        dragState = {
            pointerId: e.pointerId,
            sourceType,
            sourceElement: el,
            sourceTileIndex,
            fragData,
            tileSizePx,
            ghost
        };
    });
}

function handleGlobalPointerMove(e) {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    moveFloatingDragGhost(dragState.ghost, dragState.tileSizePx, e.clientX, e.clientY);
}

function finishDragDrop(clientX, clientY) {
    if (!dragState) return;

    const {
        sourceType,
        sourceElement,
        sourceTileIndex,
        fragData
    } = dragState;

    removeFloatingDragGhost();

    const boardFrame = document.getElementById('gpBoardFrame');
    const trayContainer = document.getElementById('gpTrayPiecesContainer');
    const cells = boardFrame ? Array.from(boardFrame.querySelectorAll('.gp-board-cell')) : [];
    const targetCellIndex = getBoardCellIndexAtPoint(clientX, clientY);
    const droppedOnTray = isPointInsideTray(clientX, clientY);

    let stateChanged = false;

    if (targetCellIndex !== -1 && cells[targetCellIndex]) {
        const targetCell = cells[targetCellIndex];
        const targetPiece = targetCell.querySelector('.gp-board-tile-piece');
        const targetIsLocked = roundState.lockedTileIndices.has(targetCellIndex);

        if (sourceType === 'board') {
            const originCell = cells[sourceTileIndex];
            if (targetCellIndex === sourceTileIndex) {
                sourceElement.style.visibility = 'visible';
            } else if (targetIsLocked) {
                sourceElement.style.visibility = 'visible';
            } else if (!targetPiece) {
                // Move to empty tile
                targetCell.appendChild(sourceElement);
                sourceElement.dataset.tileIndex = String(targetCellIndex);
                sourceElement.style.visibility = 'visible';
                stateChanged = true;
            } else {
                // Swap spots between the two board tiles
                const draggedFrag = {
                    index: Number(sourceElement.dataset.fragmentIndex),
                    row: Number(sourceElement.dataset.originRow),
                    col: Number(sourceElement.dataset.originCol),
                    dataUrl: sourceElement.dataset.dataUrl
                };
                const displacedFrag = {
                    index: Number(targetPiece.dataset.fragmentIndex),
                    row: Number(targetPiece.dataset.originRow),
                    col: Number(targetPiece.dataset.originCol),
                    dataUrl: targetPiece.dataset.dataUrl
                };

                originCell.replaceChildren();
                targetCell.replaceChildren();

                const newInTarget = createBoardPieceElement(draggedFrag);
                newInTarget.dataset.tileIndex = String(targetCellIndex);
                targetCell.appendChild(newInTarget);

                const newInOrigin = createBoardPieceElement(displacedFrag);
                newInOrigin.dataset.tileIndex = String(sourceTileIndex);
                originCell.appendChild(newInOrigin);

                stateChanged = true;
            }
        } else if (sourceType === 'tray') {
            if (targetIsLocked) {
                sourceElement.style.opacity = '1';
            } else if (!targetPiece) {
                // Place tray fragment into empty board tile
                const boardPiece = createBoardPieceElement(fragData);
                boardPiece.dataset.tileIndex = String(targetCellIndex);
                targetCell.appendChild(boardPiece);
                sourceElement.remove();
                stateChanged = true;
                requestAnimationFrame(syncTrayScrollbar);
            } else if (trayContainer) {
                // Swap: occupied board tile goes back to bottom tray card, dragged piece takes cell
                const displacedFrag = {
                    index: Number(targetPiece.dataset.fragmentIndex),
                    row: Number(targetPiece.dataset.originRow),
                    col: Number(targetPiece.dataset.originCol),
                    dataUrl: targetPiece.dataset.dataUrl
                };

                targetCell.replaceChildren();
                const boardPiece = createBoardPieceElement(fragData);
                boardPiece.dataset.tileIndex = String(targetCellIndex);
                targetCell.appendChild(boardPiece);

                const returnedTrayPiece = createTrayPieceElement(displacedFrag);
                trayContainer.insertBefore(returnedTrayPiece, sourceElement);
                sourceElement.remove();

                stateChanged = true;
                requestAnimationFrame(syncTrayScrollbar);
            }
        }
    } else if (sourceType === 'board' && droppedOnTray && activeSession.submode === 'rebuild' && trayContainer) {
        // Return unlocked board tile back to the bottom tray card in Rebuild mode
        const returnedTrayPiece = createTrayPieceElement(fragData);
        trayContainer.appendChild(returnedTrayPiece);
        sourceElement.remove();
        stateChanged = true;
        requestAnimationFrame(syncTrayScrollbar);
    } else {
        // Snap back to original position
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

    const shuffleBtn = document.getElementById('gpArrangeShuffleBtn');
    if (shuffleBtn) {
        shuffleBtn.addEventListener('click', () => {
            if (
                activeSession.gridSize === 9 &&
                activeSession.submode === 'arrange' &&
                activeSession.photoDataUrl
            ) {
                populateRearrangedFragmentsIntoBoard(activeSession.photoDataUrl);
            }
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
        submode: sessionData.submode,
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

    const isArrange9x9 = activeSession.gridSize === 9 && activeSession.submode === 'arrange';
    gameplayContainer.classList.toggle('mode-arrange', isArrange9x9);

    if (activeSession.gridSize === 9 && activeSession.submode === 'rebuild' && activeSession.photoDataUrl) {
        clearBoardFragments();
        populateSquareFragmentsIntoTray(activeSession.photoDataUrl);
    } else if (isArrange9x9 && activeSession.photoDataUrl) {
        populateRearrangedFragmentsIntoBoard(activeSession.photoDataUrl);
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
    removeFloatingDragGhost();
    dragState = null;

    const gameplayContainer = document.getElementById('activeGameplayUi');
    const myPhotoUi = document.getElementById('myPhotoUi');
    const gameplayBg = document.getElementById('screenGameplayBg');

    if (gameplayContainer) {
        gameplayContainer.classList.remove('active');
        gameplayContainer.classList.remove('mode-arrange');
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
