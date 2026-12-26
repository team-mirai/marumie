const constructorMock = jest.fn();

jest.mock("@prisma/client", () => ({
  PrismaClient: class {
    constructor(options: unknown) {
      constructorMock(options);
    }
  },
}));

// why: @types/node は NODE_ENV を readonly と定義しているので、キャスト経由で差し替える
const setNodeEnv = (value: string | undefined) => {
  (process.env as Record<string, string | undefined>).NODE_ENV = value;
};

const loadPrisma = (nodeEnv: string) => {
  jest.resetModules();
  constructorMock.mockClear();
  setNodeEnv(nodeEnv);
  delete (globalThis as { prisma?: unknown }).prisma;
  require("@/server/contexts/public-finance/infrastructure/prisma");
  return constructorMock.mock.calls[0][0] as { log: string[] };
};

describe("prisma client", () => {
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    setNodeEnv(originalNodeEnv);
    delete (globalThis as { prisma?: unknown }).prisma;
  });

  it("本番ではクエリログを出さない", () => {
    expect(loadPrisma("production").log).toEqual([]);
  });

  it("開発ではクエリログを出す", () => {
    expect(loadPrisma("development").log).toEqual(["query"]);
  });

  it("テストではクエリログを出す", () => {
    expect(loadPrisma("test").log).toEqual(["query"]);
  });
});
