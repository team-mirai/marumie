// why: jest の worker は起動したときの環境変数を引き継ぐので、起動前の親プロセスで設定する
module.exports = () => {
  process.env.TZ = "UTC";
};
