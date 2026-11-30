// テストの結果が実行環境のタイムゾーンに依存しないよう、CI と同じ UTC に固定する。
// worker を起動する前の親プロセスで設定し、各 worker に引き継がせる
module.exports = () => {
  process.env.TZ = "UTC";
};
