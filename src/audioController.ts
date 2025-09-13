// audioController.ts - Web Audio API controller for volume and EQ boosts

export class AudioController {
  private audioContext: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private sources: Set<MediaElementAudioSourceNode> = new Set();
  private voiceFilter: BiquadFilterNode | null = null;
  private bassFilter: BiquadFilterNode | null = null;
  private currentBoost: string = 'none';

  private isInitialized: boolean = false;
  private initPromise: Promise<void> | null = null;

  constructor() {
    this.initPromise = this.initAudioContext();
  }

  private async ensureInitialized(): Promise<void> {
    if (!this.isInitialized && this.initPromise) {
      await this.initPromise;
    }
  }

  private async initAudioContext(): Promise<void> {
    try {
      console.log('🎚️ Initializing AudioContext...');
      this.audioContext = new AudioContext();
      console.log('🎚️ AudioContext created, state:', this.audioContext.state);

      // Resume AudioContext if suspended (required by browser policies)
      if (this.audioContext.state === 'suspended') {
        console.log('▶️ AudioContext suspended, attempting to resume...');
        await this.audioContext.resume();
        console.log('▶️ AudioContext resumed, new state:', this.audioContext.state);
      }

      this.gainNode = this.audioContext.createGain();
      this.voiceFilter = this.audioContext.createBiquadFilter();
      this.bassFilter = this.audioContext.createBiquadFilter();

      // Set up voice boost filter (high shelf for 1-4kHz)
      this.voiceFilter.type = 'highshelf';
      this.voiceFilter.frequency.value = 2000;
      this.voiceFilter.gain.value = 0;

      // Set up bass boost filter (low shelf for 60-250Hz)
      this.bassFilter.type = 'lowshelf';
      this.bassFilter.frequency.value = 150;
      this.bassFilter.gain.value = 0;

      // Connect nodes
      this.gainNode.connect(this.voiceFilter);
      this.voiceFilter.connect(this.bassFilter);
      this.bassFilter.connect(this.audioContext.destination);

      this.isInitialized = true;
      console.log('✅ Audio context initialized successfully');
    } catch (error) {
      console.error('❌ Failed to initialize audio context:', error);
      this.isInitialized = false;
    }
  }

  public async setVolume(volume: number): Promise<void> {
    console.log('🔊 AudioController.setVolume called with:', volume);
    
    // Ensure AudioContext is properly initialized first
    await this.ensureInitialized();
    
    if (!this.audioContext || !this.gainNode || !this.isInitialized) {
      console.warn('⚠️ Audio context not initialized properly');
      return;
    }

    console.log('🎚️ AudioContext state before volume change:', this.audioContext.state);
    console.log('🔗 Connected sources count:', this.sources.size);

    // CRITICAL: If no sources are connected, volume changes won't work!
    if (this.sources.size === 0) {
      console.error('❌ CRITICAL: No audio sources connected! Volume changes will have no effect.');
      console.log('🔧 Attempting to find and connect media elements...');
      
      // Try to find and connect media elements
      const mediaElements = document.querySelectorAll('video, audio, .html5-video-player video, #movie_player video');
      console.log('🔍 Found media elements for connection:', mediaElements.length);
      
      for (const element of mediaElements) {
        await this.connectToMediaElement(element as HTMLMediaElement);
      }
      
      if (this.sources.size === 0) {
        console.error('❌ Still no sources connected after attempting reconnection');
        return;
      }
    }

    try {
      // Resume AudioContext if suspended
      if (this.audioContext.state === 'suspended') {
        console.log('▶️ Resuming suspended AudioContext for volume change');
        await this.audioContext.resume();
      }

      // Volume is 0-600%, so gain is volume/100
      const gainValue = volume / 100;
      this.gainNode.gain.value = gainValue;
      console.log('✅ Volume set successfully:', {
        requestedVolume: volume,
        gainValue: gainValue,
        actualGainValue: this.gainNode.gain.value,
        audioContextState: this.audioContext.state,
        connectedSources: this.sources.size
      });
    } catch (error) {
      console.error('❌ Failed to set volume:', error);
    }
  }

  public async applyBoost(boost: string): Promise<void> {
    if (!this.audioContext) {
      console.warn('Audio context not initialized');
      return;
    }

    try {
      // Resume AudioContext if suspended
      if (this.audioContext.state === 'suspended') {
        await this.audioContext.resume();
      }

      if (!this.voiceFilter || !this.bassFilter) return;

      // Reset previous boosts
      this.voiceFilter.gain.value = 0;
      this.bassFilter.gain.value = 0;

      this.currentBoost = boost;

      if (boost === 'voice') {
        this.voiceFilter.gain.value = 6; // Boost 1-4kHz by 6dB
        console.log('Voice boost applied');
      } else if (boost === 'bass') {
        this.bassFilter.gain.value = 6; // Boost 60-250Hz by 6dB
        console.log('Bass boost applied');
      } else {
        console.log('No boost applied');
      }
    } catch (error) {
      console.error('Failed to apply boost:', error);
    }
  }

  public async connectToMediaElement(mediaElement: HTMLMediaElement): Promise<void> {
    console.log('🔗 Attempting to connect to media element:', {
      tagName: mediaElement.tagName,
      src: mediaElement.src || mediaElement.currentSrc,
      readyState: mediaElement.readyState,
      paused: mediaElement.paused
    });

    // Ensure AudioContext is properly initialized first
    await this.ensureInitialized();

    if (!this.audioContext || !this.gainNode || !this.isInitialized) {
      console.warn('⚠️ Audio context not initialized properly');
      return;
    }

    // Use a custom property to track connection status and avoid reconnecting.
    if ((mediaElement as any).__volumeBoosterConnected) {
      console.log('⏭️ Media element already connected, skipping');
      return;
    }

    try {
      // Resume AudioContext if suspended
      if (this.audioContext.state === 'suspended') {
        console.log('▶️ Resuming suspended AudioContext');
        await this.audioContext.resume();
      }

      console.log('🎚️ AudioContext state:', this.audioContext.state);
      const source = this.audioContext.createMediaElementSource(mediaElement);
      source.connect(this.gainNode);
      this.sources.add(source);
      (mediaElement as any).__volumeBoosterConnected = true;
      console.log('✅ Successfully connected to media element. Total sources:', this.sources.size);
    } catch (error) {
      console.error('❌ Failed to connect to media element:', error);
      // If connection fails due to user gesture requirement, show helpful message
      if (error instanceof Error && error.message.includes('user gesture')) {
        console.log('💡 TIP: AudioContext requires user interaction. Try clicking on the page first.');
      }
    }
  }

  public disconnect(): void {
    this.sources.forEach(source => {
      source.disconnect();
    });
    this.sources.clear();
    // Note: We are not cleaning up the `__volumeBoosterConnected` property
    // on media elements here, as it's complex to track them all.
    // This property will be cleared on page reload anyway.
  }

  public getCurrentBoost(): string {
    return this.currentBoost;
  }

  public isAudioPlaying(): boolean {
    // Check if there are any media elements playing
    const mediaElements = document.querySelectorAll('video, audio');
    console.log('🎵 Checking for playing audio, found elements:', mediaElements.length);
    
    for (const element of mediaElements) {
      const media = element as HTMLMediaElement;
      if (!media.paused) {
        console.log('▶️ Found playing media:', {
          tagName: media.tagName,
          src: media.src || media.currentSrc,
          currentTime: media.currentTime,
          volume: media.volume
        });
        return true;
      }
    }
    console.log('⏹️ No media currently playing');
    return false;
  }
}

// Singleton instance
let audioController: AudioController | null = null;

export function getAudioController(): AudioController {
  if (!audioController) {
    audioController = new AudioController();
  }
  return audioController;
}