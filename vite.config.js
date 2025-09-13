(async () => {
  const { defineConfig } = await import('vite');

  return defineConfig({
    appType: 'custom',
    build: {
      rollupOptions: {
        input: {
          popup: 'src/popup.html',
          content: 'src/content.ts',
          background: 'src/background.ts',
        },
        output: {
          entryFileNames: (chunkInfo) => {
            return chunkInfo.name + '.js';
          },
        },
      },
      outDir: 'dist',
      emptyOutDir: true,
      manifest: false,
    },
  });
})();