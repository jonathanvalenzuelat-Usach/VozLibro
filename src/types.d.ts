export {}

declare global {
  interface Window {
    audiobook: {
      createMp3(options: {
        text: string
        voice: string
        rate: string
        suggestedName: string
      }): Promise<{ canceled: boolean; path?: string }>
      revealFile(path: string): Promise<void>
      getAudioUrl(path: string): Promise<string>
      onProgress(callback: (progress: { percent: number; message: string }) => void): () => void
    }
  }
}
