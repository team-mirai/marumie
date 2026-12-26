export interface DocumentMaskingQueue {
  readonly enabled: boolean;
  // why: キューは同じメッセージを 2 回以上届けうるので、書類は指定せず、受け取った側が DB で着手を取り合う（#1812）
  notify(): Promise<void>;
}
