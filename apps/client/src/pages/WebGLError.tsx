export function WebGLError() {
  return (
    <main className="flex h-full w-full items-center justify-center bg-[#080B14] p-6 text-[#F5F7FA]">
      <div className="glass-panel max-w-lg rounded-2xl p-8 text-center">
        <h1 className="font-display text-2xl font-bold text-[#FF6B35]">
          WebGL2 Required
        </h1>
        <p className="mt-4 text-sm text-[#F5F7FA]/80">
          Turbo Rush renders its 3D racing world using WebGL2, which is currently
          unavailable in this browser context.
        </p>
        <ul className="mt-5 space-y-2 text-left text-sm text-[#F5F7FA]/75">
          <li>• Enable hardware acceleration in your browser settings.</li>
          <li>• Update Chrome, Edge, Firefox, or Safari to a recent version.</li>
          <li>• Update your graphics drivers and restart the browser.</li>
        </ul>
      </div>
    </main>
  );
}
