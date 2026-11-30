import { setupPhotoPuzzle } from './gameplay.js';

const STORAGE_KEY = 'tileypop_player_state_v1';

const defaultState = {
    coins: 250,
    musicEnabled: false,
    soundEnabled: true,
    language: 'English'
};

function loadPlayerState() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return { ...defaultState };
        const parsed = JSON.parse(raw);
        return {
            coins: typeof parsed.coins === 'number' ? parsed.coins : defaultState.coins,
            musicEnabled: typeof parsed.musicEnabled === 'boolean' ? parsed.musicEnabled : defaultState.musicEnabled,
            soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : defaultState.soundEnabled,
            language: typeof parsed.language === 'string' ? parsed.language : defaultState.language
        };
    } catch {
        return { ...defaultState };
    }
}

function savePlayerState() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
            coins,
            musicEnabled,
            soundEnabled,
            language
        }));
    } catch {
        // Ignore storage quota or restricted storage errors
    }
}

let { coins, musicEnabled, soundEnabled, language } = loadPlayerState();
let selectedGridSize = 3;
let selectedPhotoSubmode = 'arrange';
let uploadedPhotoDataUrl = null;
let previousScreenBeforeSettings = 'menu';

function lockPortraitOrientation() {
    if (screen.orientation && screen.orientation.lock) {
        screen.orientation.lock('portrait').catch(() => {});
    }
}

function transitionToLoadingScreen() {
    const studioScreen = document.getElementById('screenStudio');
    const loadingBg = document.getElementById('screenLoadingBg');
    const loadingUi = document.getElementById('loadingUi');

    studioScreen.classList.remove('active');
    loadingBg.classList.add('active');
    loadingUi.classList.add('active');

    runLoadingSequence();
}

function runLoadingSequence() {
    let currentProgress = 0;
    const fillElement = document.getElementById('progressBarFill');
    const textElement = document.getElementById('loadingText');

    let dotCounter = 0;
    const textInterval = setInterval(() => {
        dotCounter = (dotCounter % 3) + 1;
        textElement.textContent = 'Loading' + '.'.repeat(dotCounter);
    }, 400);

    const totalDuration = 2500;
    const intervalStep = 25;
    const incrementAmount = 100 / (totalDuration / intervalStep);

    const progressInterval = setInterval(() => {
        currentProgress += incrementAmount;
        if (currentProgress >= 100) {
            currentProgress = 100;
            clearInterval(progressInterval);
            clearInterval(textInterval);

            setTimeout(transitionToMenuScreen, 350);
        }

        const roundedProgress = Math.floor(currentProgress);
        fillElement.style.width = roundedProgress + '%';
    }, intervalStep);
}

function transitionToMenuScreen() {
    const loadingBg = document.getElementById('screenLoadingBg');
    const loadingUi = document.getElementById('loadingUi');
    const menuBg = document.getElementById('screenMenuBg');
    const menuUi = document.getElementById('menuUi');

    loadingBg.classList.remove('active');
    loadingUi.classList.remove('active');

    menuBg.classList.add('active');
    menuUi.classList.add('active');
}

function transitionHomeToGameplay() {
    const menuBg = document.getElementById('screenMenuBg');
    const menuUi = document.getElementById('menuUi');
    const gameplayBg = document.getElementById('screenGameplayBg');
    const gameplayUi = document.getElementById('gameplayUi');

    menuBg.classList.remove('active');
    menuUi.classList.remove('active');

    gameplayBg.classList.add('active');
    gameplayUi.classList.add('active');
}

function transitionGameplayToHome() {
    const gameplayBg = document.getElementById('screenGameplayBg');
    const gameplayUi = document.getElementById('gameplayUi');
    const menuBg = document.getElementById('screenMenuBg');
    const menuUi = document.getElementById('menuUi');

    gameplayBg.classList.remove('active');
    gameplayUi.classList.remove('active');

    menuBg.classList.add('active');
    menuUi.classList.add('active');
}

function transitionGameplayToMyPhoto() {
    const gameplayUi = document.getElementById('gameplayUi');
    const gameplayBg = document.getElementById('screenGameplayBg');
    const myPhotoUi = document.getElementById('myPhotoUi');

    gameplayUi.classList.remove('active');
    gameplayBg.classList.add('active');
    myPhotoUi.classList.add('active');
}

function transitionMyPhotoToGameplay() {
    const myPhotoUi = document.getElementById('myPhotoUi');
    const gameplayBg = document.getElementById('screenGameplayBg');
    const gameplayUi = document.getElementById('gameplayUi');

    myPhotoUi.classList.remove('active');
    gameplayBg.classList.add('active');
    gameplayUi.classList.add('active');
}

function transitionMyPhotoToGamePlayScreen() {
    const myPhotoUi = document.getElementById('myPhotoUi');
    const gameplayBg = document.getElementById('screenGameplayBg');
    const gamePlayUi = document.getElementById('gamePlayUi');

    myPhotoUi.classList.remove('active');
    gameplayBg.classList.remove('active');
    gamePlayUi.classList.add('active');
}

function transitionGamePlayScreenToMyPhoto() {
    const gamePlayUi = document.getElementById('gamePlayUi');
    const gameplayBg = document.getElementById('screenGameplayBg');
    const myPhotoUi = document.getElementById('myPhotoUi');

    gamePlayUi.classList.remove('active');
    gameplayBg.classList.add('active');
    myPhotoUi.classList.add('active');
}

function selectPhotoSubmode(submode) {
    selectedPhotoSubmode = submode;
    document.getElementById('arrangeModeBtn').classList.toggle('active', submode === 'arrange');
    document.getElementById('rebuildModeBtn').classList.toggle('active', submode === 'rebuild');
}

function setUploadActionIcon(hasPhoto) {
    const btn = document.getElementById('uploadActionBtn');
    const icon = document.getElementById('uploadActionIcon');
    if (!btn || !icon) return;

    if (hasPhoto) {
        btn.setAttribute('aria-label', 'Delete Uploaded Photo');
        icon.innerHTML = `
            <path d="M3 6h18"/>
            <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/>
            <path d="M19 6l-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6"/>
            <line x1="10" y1="11" x2="10" y2="17"/>
            <line x1="14" y1="11" x2="14" y2="17"/>
        `;
    } else {
        btn.setAttribute('aria-label', 'Upload Photo');
        icon.innerHTML = `
            <path d="M12 15V4"/>
            <polyline points="7 9 12 4 17 9"/>
            <path d="M5 17v2a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-2"/>
        `;
    }
}

function clearUploadedPhoto() {
    uploadedPhotoDataUrl = null;
    const fileInput = document.getElementById('myPhotoFileInput');
    if (fileInput) {
        fileInput.value = '';
    }
    document.getElementById('uploadPhotoLabel').textContent = 'Upload a Photo';
    setUploadActionIcon(false);
}

function handleUploadActionBtnClick(event) {
    event.stopPropagation();
    if (uploadedPhotoDataUrl) {
        clearUploadedPhoto();
    } else {
        triggerMyPhotoUpload();
    }
}

function selectGridMode(size) {
    selectedGridSize = size;
    document.querySelectorAll('.grid-option-card').forEach((card) => {
        card.classList.toggle('active', Number(card.dataset.grid) === size);
    });
}

function stepGridMode(delta) {
    const sizes = [3, 6, 9];
    const currentIndex = sizes.indexOf(selectedGridSize);
    const nextIndex = (currentIndex + delta + sizes.length) % sizes.length;
    selectGridMode(sizes[nextIndex]);
}

function triggerMyPhotoUpload() {
    document.getElementById('myPhotoFileInput').click();
}

function handleMyPhotoFileSelected(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    document.getElementById('uploadPhotoLabel').textContent = file.name;
    const reader = new FileReader();
    reader.onload = function (e) {
        uploadedPhotoDataUrl = e.target.result;
        setUploadActionIcon(true);
    };
    reader.readAsDataURL(file);
}

function handleMyPhotoContinue() {
    const validGrids = [3, 6, 9];
    const validSubmodes = ['arrange', 'rebuild'];
    if (!validGrids.includes(selectedGridSize)) return;
    if (!validSubmodes.includes(selectedPhotoSubmode)) return;
    if (!uploadedPhotoDataUrl) return;

    transitionMyPhotoToGamePlayScreen();
    setupPhotoPuzzle({
        gridSize: selectedGridSize,
        submode: selectedPhotoSubmode,
        photoDataUrl: uploadedPhotoDataUrl
    });
}

function openSettingsScreen(sourceScreen) {
    previousScreenBeforeSettings = sourceScreen;

    const menuBg = document.getElementById('screenMenuBg');
    const menuUi = document.getElementById('menuUi');
    const gameplayBg = document.getElementById('screenGameplayBg');
    const gameplayUi = document.getElementById('gameplayUi');
    const myPhotoUi = document.getElementById('myPhotoUi');
    const gamePlayUi = document.getElementById('gamePlayUi');
    const settingsUi = document.getElementById('settingsUi');

    menuBg.classList.remove('active');
    menuUi.classList.remove('active');
    gameplayUi.classList.remove('active');
    myPhotoUi.classList.remove('active');
    gamePlayUi.classList.remove('active');

    gameplayBg.classList.add('active');
    settingsUi.classList.add('active');
}

function closeSettingsScreen() {
    const settingsUi = document.getElementById('settingsUi');
    const gameplayBg = document.getElementById('screenGameplayBg');
    const gameplayUi = document.getElementById('gameplayUi');
    const menuBg = document.getElementById('screenMenuBg');
    const menuUi = document.getElementById('menuUi');

    settingsUi.classList.remove('active');

    if (previousScreenBeforeSettings === 'gameplay') {
        gameplayBg.classList.add('active');
        gameplayUi.classList.add('active');
    } else {
        gameplayBg.classList.remove('active');
        menuBg.classList.add('active');
        menuUi.classList.add('active');
    }
}

function syncAudioUi() {
    const musicBtn = document.getElementById('musicToggleBtn');
    const soundBtn = document.getElementById('soundToggleBtn');
    if (musicBtn) {
        musicBtn.classList.toggle('is-on', musicEnabled);
        musicBtn.setAttribute('aria-pressed', String(musicEnabled));
    }
    if (soundBtn) {
        soundBtn.classList.toggle('is-on', soundEnabled);
        soundBtn.setAttribute('aria-pressed', String(soundEnabled));
    }
}

function toggleSettingAudio(type) {
    if (type === 'music') {
        musicEnabled = !musicEnabled;
    } else if (type === 'sound') {
        soundEnabled = !soundEnabled;
    }
    syncAudioUi();
    savePlayerState();
}

function handleSettingsOption(option) {
    console.log('Settings option clicked:', option);
}

function handleSettingsFooter(action) {
    console.log('Settings footer action:', action);
}

function updateCurrencyDisplay() {
    const formatted = coins.toLocaleString();
    document.getElementById('coinCount').textContent = formatted;
    const myPhotoCoinEl = document.getElementById('myPhotoCoinCount');
    if (myPhotoCoinEl) {
        myPhotoCoinEl.textContent = formatted;
    }
}

function handleCurrencyPlus(type) {
    console.log('Currency plus clicked:', type);
}

function handleMenuAction(actionType) {
    if (actionType === 'play') {
        transitionHomeToGameplay();
    } else if (actionType === 'settings') {
        openSettingsScreen('menu');
    } else {
        console.log('Menu action triggered:', actionType);
    }
}

function handleGameplaySettings() {
    openSettingsScreen('gameplay');
}

function selectGameMode(mode) {
    if (mode === 'my-photo') {
        transitionGameplayToMyPhoto();
        return;
    }
    console.log('Selected game mode:', mode);
}

function bindMenuEvents() {
    document.getElementById('homeCoinPlusBtn').addEventListener('click', () => handleCurrencyPlus('coins'));
    document.getElementById('myPhotoCoinPlusBtn').addEventListener('click', () => handleCurrencyPlus('coins'));

    document.getElementById('homePlayBtn').addEventListener('click', () => handleMenuAction('play'));
    document.getElementById('homeProgressBtn').addEventListener('click', () => handleMenuAction('progress'));
    document.getElementById('homeStoreBtn').addEventListener('click', () => handleMenuAction('store'));
    document.getElementById('homeSettingsBtn').addEventListener('click', () => handleMenuAction('settings'));

    document.getElementById('gameplayHomeBtn').addEventListener('click', transitionGameplayToHome);
    document.getElementById('gameplaySettingsBtn').addEventListener('click', handleGameplaySettings);

    document.querySelectorAll('.mode-card').forEach((card) => {
        const mode = card.dataset.mode;
        card.addEventListener('click', () => selectGameMode(mode));
        const playBtn = card.querySelector('.mode-play-btn');
        if (playBtn) {
            playBtn.addEventListener('click', (event) => {
                event.stopPropagation();
                selectGameMode(mode);
            });
        }
    });

    document.getElementById('myPhotoBackBtn').addEventListener('click', transitionMyPhotoToGameplay);
    document.getElementById('gridPrevBtn').addEventListener('click', () => stepGridMode(-1));
    document.getElementById('gridNextBtn').addEventListener('click', () => stepGridMode(1));

    document.querySelectorAll('.grid-option-card').forEach((card) => {
        card.addEventListener('click', () => selectGridMode(Number(card.dataset.grid)));
    });

    document.getElementById('myPhotoFileInput').addEventListener('change', handleMyPhotoFileSelected);
    document.getElementById('uploadPhotoCard').addEventListener('click', triggerMyPhotoUpload);
    document.getElementById('uploadActionBtn').addEventListener('click', handleUploadActionBtnClick);

    document.getElementById('arrangeModeBtn').addEventListener('click', () => selectPhotoSubmode('arrange'));
    document.getElementById('rebuildModeBtn').addEventListener('click', () => selectPhotoSubmode('rebuild'));
    document.getElementById('myPhotoContinueBtn').addEventListener('click', handleMyPhotoContinue);

    document.getElementById('gamePlayBackBtn').addEventListener('click', transitionGamePlayScreenToMyPhoto);

    document.getElementById('settingsCloseBtn').addEventListener('click', closeSettingsScreen);
    document.getElementById('musicToggleBtn').addEventListener('click', () => toggleSettingAudio('music'));
    document.getElementById('soundToggleBtn').addEventListener('click', () => toggleSettingAudio('sound'));

    document.querySelectorAll('.settings-row-card').forEach((card) => {
        card.addEventListener('click', () => handleSettingsOption(card.dataset.option));
    });

    document.querySelectorAll('.settings-footer-btn').forEach((btn) => {
        btn.addEventListener('click', () => handleSettingsFooter(btn.dataset.footer));
    });
}

window.addEventListener('load', () => {
    lockPortraitOrientation();
    updateCurrencyDisplay();
    syncAudioUi();
    const langEl = document.getElementById('settingsLanguageValue');
    if (langEl) langEl.textContent = language;
    bindMenuEvents();

    setTimeout(() => {
        transitionToLoadingScreen();
    }, 3000);
});

window.addEventListener('orientationchange', () => {
    lockPortraitOrientation();
});
