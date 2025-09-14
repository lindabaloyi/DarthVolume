// popup.ts - Main popup logic for Voluminous extension
import './tailwind.css';
import './popup.css';

interface Settings {
  darkMode: boolean;
  invertScroll: boolean;
  showFooter: boolean;
  volume: number;
  lastBoost: string;
}

class PopupController {
  private volumeSlider: HTMLInputElement;
  private volumeValue: HTMLElement;
  private defaultBtn: HTMLElement;
  private voiceBoostBtn: HTMLElement;
  private bassBoostBtn: HTMLElement;
  private noAudioMsg: HTMLElement;
  private footer: HTMLElement;
  private settingsToggle: HTMLElement;
  private settingsPanel: HTMLElement;
  private darkModeCheckbox: HTMLInputElement;
  private invertScrollCheckbox: HTMLInputElement;
  private showFooterCheckbox: HTMLInputElement;
  private settings: Settings;

  constructor() {
    this.volumeSlider = document.getElementById('volume-slider') as HTMLInputElement;
    this.volumeValue = document.getElementById('volume-value') as HTMLElement;
    this.defaultBtn = document.getElementById('default-btn') as HTMLElement;
    this.voiceBoostBtn = document.getElementById('voice-boost-btn') as HTMLElement;
    this.bassBoostBtn = document.getElementById('bass-boost-btn') as HTMLElement;
    this.noAudioMsg = document.getElementById('no-audio-msg') as HTMLElement;
    this.footer = document.getElementById('footer') as HTMLElement;
    this.settingsToggle = document.getElementById('settings-toggle') as HTMLElement;
    this.settingsPanel = document.getElementById('settings-panel') as HTMLElement;
    this.darkModeCheckbox = document.getElementById('dark-mode') as HTMLInputElement;
    this.invertScrollCheckbox = document.getElementById('invert-scroll') as HTMLInputElement;
    this.showFooterCheckbox = document.getElementById('show-footer') as HTMLInputElement;

    this.settings = {
      darkMode: false,
      invertScroll: false,
      showFooter: true,
      volume: 100,
      lastBoost: 'none'
    };

    this.init();
  }

  private async init(): Promise<void> {
    await this.loadSettings();
    this.applySettings();
    this.setupEventListeners();
    this.updateVolumeDisplay();
  }

  private async loadSettings(): Promise<void> {
    try {
      const result = await chrome.storage.sync.get(this.settings);
      this.settings = { ...this.settings, ...result };
    } catch (error) {
      console.error('Failed to load settings:', error);
    }
  }

  private async saveSettings(): Promise<void> {
    try {
      await chrome.storage.sync.set(this.settings);
    } catch (error) {
      console.error('Failed to save settings:', error);
    }
  }

  private applySettings(): void {
    if (this.settings.darkMode) {
      document.body.classList.add('dark');
    }
    this.darkModeCheckbox.checked = this.settings.darkMode;
    this.invertScrollCheckbox.checked = this.settings.invertScroll;
    this.showFooterCheckbox.checked = this.settings.showFooter;
    this.footer.style.display = this.settings.showFooter ? 'block' : 'none';
    this.volumeSlider.value = this.settings.volume.toString();
    this.updateBoostButtons();
  }

  private setupEventListeners(): void {
    console.log('🎧 Setting up event listeners...');
    this.volumeSlider.addEventListener('input', this.onVolumeChange.bind(this));
    this.volumeSlider.addEventListener('wheel', this.onWheel.bind(this), { passive: false });
    this.defaultBtn.addEventListener('click', this.onDefaultClick.bind(this));
    this.voiceBoostBtn.addEventListener('click', this.onVoiceBoostClick.bind(this));
    this.bassBoostBtn.addEventListener('click', this.onBassBoostClick.bind(this));
    this.settingsToggle.addEventListener('click', this.onSettingsToggle.bind(this));
    this.darkModeCheckbox.addEventListener('change', this.onDarkModeChange.bind(this));
    this.invertScrollCheckbox.addEventListener('change', this.onInvertScrollChange.bind(this));
    this.showFooterCheckbox.addEventListener('change', this.onShowFooterChange.bind(this));
    console.log('✅ Event listeners attached, wheel listener passive:', false);
  }

  private onVolumeChange(): void {
    const volume = parseInt(this.volumeSlider.value, 10);
    console.log('🔊 Volume changed to:', volume);
    this.settings.volume = volume;
    this.updateVolumeDisplay();
    this.sendVolumeToTab(volume);
    this.saveSettings();
  }

  private onDefaultClick(): void {
    this.volumeSlider.value = '100';
    this.settings.volume = 100;
    this.settings.lastBoost = 'none';
    this.updateVolumeDisplay();
    this.sendVolumeToTab(100);
    this.sendBoostToTab('none');
    this.saveSettings();
  }

  private toggleBoost(boostType: 'voice' | 'bass'): void {
    if (this.settings.lastBoost === boostType) {
      this.settings.lastBoost = 'none';
    } else {
      this.settings.lastBoost = boostType;
    }
    this.sendBoostToTab(this.settings.lastBoost);
    this.updateBoostButtons();
    this.saveSettings();
  }

  private onVoiceBoostClick(): void {
    this.toggleBoost('voice');
  }

  private onBassBoostClick(): void {
    this.toggleBoost('bass');
  }

  private updateBoostButtons(): void {
    this.voiceBoostBtn.classList.toggle('active', this.settings.lastBoost === 'voice');
    this.bassBoostBtn.classList.toggle('active', this.settings.lastBoost === 'bass');
  }

  private onSettingsToggle(): void {
    this.settingsPanel.style.display = this.settingsPanel.style.display === 'none' ? 'block' : 'none';
  }

  private onDarkModeChange(): void {
    this.settings.darkMode = this.darkModeCheckbox.checked;
    this.applySettings();
    this.saveSettings();
  }

  private onInvertScrollChange(): void {
    this.settings.invertScroll = this.invertScrollCheckbox.checked;
    this.saveSettings();
  }

  private onShowFooterChange(): void {
    this.settings.showFooter = this.showFooterCheckbox.checked;
    this.applySettings();
    this.saveSettings();
  }

  private onWheel(event: WheelEvent): void {
    console.log('🔄 Wheel event detected:', {
      deltaY: event.deltaY,
      currentVolume: this.volumeSlider.value,
      invertScroll: this.settings.invertScroll
    });
    
    event.preventDefault();

    const step = 5;
    // A negative deltaY corresponds to scrolling up (increase volume),
    // and a positive deltaY corresponds to scrolling down (decrease volume).
    let delta = event.deltaY < 0 ? step : -step;

    if (this.settings.invertScroll) {
      delta = -delta;
    }

    const currentValue = parseInt(this.volumeSlider.value, 10);
    // It's good practice to define min/max, but let's assume they are set in HTML.
    // Fallback to 0 and 600 (based on audioController.ts) if not present.
    const min = parseInt(this.volumeSlider.min, 10) || 0;
    const max = parseInt(this.volumeSlider.max, 10) || 600;

    let newValue = currentValue + delta;

    // Clamp the new value to be within the min/max range.
    newValue = Math.max(min, Math.min(newValue, max));

    console.log('🔄 Wheel calculation:', {
      delta,
      currentValue,
      newValue,
      min,
      max,
      willUpdate: newValue !== currentValue
    });

    if (newValue !== currentValue) {
      this.volumeSlider.value = newValue.toString();
      // Trigger the existing volume change handler to update everything.
      this.onVolumeChange();
    }
  }

  private updateVolumeDisplay(): void {
    this.volumeValue.textContent = `${this.volumeSlider.value}%`;
  }

  private async sendVolumeToTab(volume: number): Promise<void> {
    try {
      console.log('📤 Sending volume to tab:', volume);
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      console.log('📋 Active tab:', tab?.url, 'ID:', tab?.id);
      
      if (tab?.id) {
        const response = await chrome.tabs.sendMessage(tab.id, { action: 'setVolume', volume });
        console.log('📥 Response from content script:', response);
      } else {
        console.warn('⚠️ No active tab found');
      }
    } catch (error) {
      console.error('❌ Could not send volume to tab:', error);
    }
  }

  private async sendBoostToTab(boost: string): Promise<void> {
    try {
      console.log('📤 Sending boost to tab:', boost);
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      if (tab?.id) {
        const response = await chrome.tabs.sendMessage(tab.id, { action: 'applyBoost', boost });
        console.log('📥 Boost response from content script:', response);
      } else {
        console.warn('⚠️ No active tab found for boost');
      }
    } catch (error) {
      console.error('❌ Could not send boost to tab:', error);
    }
  }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  new PopupController();
});