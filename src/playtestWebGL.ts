/** 是否跑在软件光栅化上（SwiftShader、llvmpipe 等） */
export function softwareGL() {
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') ?? c.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
  } catch {
    return false;
  }
}

export type CaptureCanvas = HTMLCanvasElement & { redrawForCapture?: (full: boolean) => void };

/** 仅供开发环境的试玩截图使用。只重绘已有场景，不更新物理、动画或输入。 */
export function bindCapture(
  renderer: { domElement: HTMLCanvasElement; getPixelRatio(): number; setPixelRatio(dpr: number): void },
  draw: () => void,
) {
  const canvas: CaptureCanvas = renderer.domElement;
  let saved: number | undefined;
  canvas.redrawForCapture = full => {
    if (full) {
      saved = renderer.getPixelRatio();
      if (saved >= 1) return;
      renderer.setPixelRatio(1);
    } else {
      if (saved === undefined || saved >= 1) return;
      renderer.setPixelRatio(saved);
      saved = undefined;
    }
    draw();
  };
  return () => { delete canvas.redrawForCapture; };
}
