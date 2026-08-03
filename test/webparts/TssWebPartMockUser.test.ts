import TssWebPart from "../../src/webparts/tss/TssWebPart";

let mockEnvAllowMockUser: string | boolean = "true";

jest.mock("@microsoft/sp-http", () => ({}));
jest.mock("../../src/webparts/tss/Tss", () => () => null);

jest.mock("../../src/config/EnvConfig", () => ({
  get ENV_TSS_ALLOW_MOCK_USER() {
    return mockEnvAllowMockUser;
  },
}));

jest.mock("@microsoft/sp-webpart-base", () => ({
  BaseClientSideWebPart: class BaseClientSideWebPart {
    public context: any = {};
    public domElement: any = {};
    public onInit(): Promise<void> {
      return Promise.resolve();
    }
    public render(): void {}
  },
}));

jest.mock("@microsoft/sp-core-library", () => ({
  Version: {
    parse: (v: string) => v,
  },
}));

jest.mock("@fluentui/react/lib/Icons", () => ({
  initializeIcons: jest.fn(),
}));

describe("TssWebPart - getMockUserEmail Security Hardening", () => {
  const originalWindow = global.window;

  function setMockWindowLocation(opts: {
    hostname?: string;
    pathname?: string;
    href?: string;
    search?: string;
    hash?: string;
  }) {
    const hostname = opts.hostname ?? "localhost";
    const pathname = opts.pathname ?? "/";
    const search = opts.search ?? "";
    const hash = opts.hash ?? "";
    const href = opts.href ?? `https://${hostname}${pathname}${search}${hash}`;

    (global as any).window = {
      location: {
        hostname,
        pathname,
        href,
        search,
        hash,
      },
    };
  }

  afterEach(() => {
    (global as any).window = originalWindow;
  });

  // Test case 1: ENV_TSS_ALLOW_MOCK_USER = "false" -> Trả về null dù URL có chứa ?mockUser=admin@ctin.vn
  it("Test case 1: returns null when ENV_TSS_ALLOW_MOCK_USER is false even if URL has ?mockUser", () => {
    mockEnvAllowMockUser = "false";
    setMockWindowLocation({
      hostname: "localhost",
      search: "?mockUser=admin@ctin.vn",
    });

    const webPart = new TssWebPart();
    const result = (webPart as any).getMockUserEmail();
    expect(result).toBeNull();
  });

  // Test case 2: URL hostname = "mycompany.sharepoint.com" và href chứa "staging" nhưng ENV_TSS_ALLOW_MOCK_USER = "false" -> Trả về null
  it("Test case 2: returns null for staging URL when ENV_TSS_ALLOW_MOCK_USER is false", () => {
    mockEnvAllowMockUser = "false";
    setMockWindowLocation({
      hostname: "mycompany-staging.sharepoint.com",
      pathname: "/sites/staging/workbench.aspx",
      href: "https://mycompany-staging.sharepoint.com/sites/staging/workbench.aspx?mockUser=admin@ctin.vn",
      search: "?mockUser=admin@ctin.vn",
    });

    const webPart = new TssWebPart();
    const result = (webPart as any).getMockUserEmail();
    expect(result).toBeNull();
  });

  // Test case 3: ENV_TSS_ALLOW_MOCK_USER = "true" + hostname = "localhost" + ?mockUser=test@ctin.vn -> Trả về "test@ctin.vn"
  it("Test case 3: returns mock user email when ENV_TSS_ALLOW_MOCK_USER is true on localhost", () => {
    mockEnvAllowMockUser = "true";
    setMockWindowLocation({
      hostname: "localhost",
      search: "?mockUser=test@ctin.vn",
    });

    const webPart = new TssWebPart();
    const result = (webPart as any).getMockUserEmail();
    expect(result).toBe("test@ctin.vn");
  });

  // Additional test case: Staging hostname or href should be REJECTED even when ENV_TSS_ALLOW_MOCK_USER = "true"
  it("returns null on staging hostname or href even when ENV_TSS_ALLOW_MOCK_USER is true", () => {
    mockEnvAllowMockUser = "true";
    setMockWindowLocation({
      hostname: "mycompany-staging.sharepoint.com",
      href: "https://mycompany-staging.sharepoint.com/sites/app?mockUser=test@ctin.vn",
      search: "?mockUser=test@ctin.vn",
    });

    const webPart = new TssWebPart();
    const result = (webPart as any).getMockUserEmail();
    expect(result).toBeNull();
  });

  // Additional test case: workbench.aspx on sharepoint host allows mock user if ENV_TSS_ALLOW_MOCK_USER = "true"
  it("allows mock user on workbench.aspx when ENV_TSS_ALLOW_MOCK_USER is true", () => {
    mockEnvAllowMockUser = "true";
    setMockWindowLocation({
      hostname: "ctinhn.sharepoint.com",
      pathname: "/sites/ho-tro-ky-thuat/_layouts/15/workbench.aspx",
      search: "?mockUser=workbench@ctin.vn",
    });

    const webPart = new TssWebPart();
    const result = (webPart as any).getMockUserEmail();
    expect(result).toBe("workbench@ctin.vn");
  });
});
