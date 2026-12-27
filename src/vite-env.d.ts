/// <reference types="vite/client" />

declare module 'onnxruntime-web' {
  export const env: {
    wasm: {
      wasmPaths?: string;
    };
  };

  export class Tensor {
    readonly data: Float32Array | Uint8Array | Int32Array;
    readonly dims: readonly number[];
    constructor(type: string, data: Float32Array | Uint8Array | Int32Array, dims: readonly number[]);
  }

  export interface InferenceSession {
    readonly inputNames: readonly string[];
    readonly outputNames: readonly string[];
    run(feeds: Record<string, Tensor>): Promise<Record<string, Tensor>>;
  }

  export const InferenceSession: {
    create(
      model: Uint8Array | ArrayBuffer | string,
      options?: { executionProviders?: string[] }
    ): Promise<InferenceSession>;
  };
}
