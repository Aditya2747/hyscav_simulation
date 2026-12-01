// Deterministic simulation presets & telemetry payloads for HySCAV Demo
window.HYSCAV_DATA = {
  featureCatalog: [
    { key: "has_reentrancy", label: "has_reentrancy", weight: 4.8 },
    { key: "has_unchecked_call", label: "has_unchecked_call", weight: 3.9 },
    { key: "has_tx_origin", label: "has_tx_origin", weight: 3.2 },
    { key: "has_overflow", label: "has_overflow", weight: 2.6 },
    { key: "external_calls", label: "external_calls", weight: 2.4 },
    { key: "state_after_call", label: "state_after_call", weight: 4.1 },
    { key: "delegatecall_used", label: "delegatecall_used", weight: 3.7 },
    { key: "selfdestruct_used", label: "selfdestruct_used", weight: 3.5 },
    { key: "payable_funcs", label: "payable_funcs", weight: 1.4 },
    { key: "low_level_call", label: "low_level_call", weight: 2.8 },
    { key: "timestamp_dep", label: "timestamp_dep", weight: 1.5 },
    { key: "unprotected_eth", label: "unprotected_eth", weight: 4.4 },
    { key: "loop_external", label: "loop_external", weight: 2.2 },
    { key: "contract_complexity", label: "contract_complexity", weight: 1.8 },
    { key: "missing_access_ctrl", label: "missing_access_ctrl", weight: 3.4 },
    { key: "inline_assembly", label: "inline_assembly", weight: 2.1 },
    { key: "solc_lt_08", label: "solc_lt_08", weight: 1.9 },
    { key: "shadowing_state", label: "shadowing_state", weight: 1.2 }
  ],

  presets: {
    professor: {
      id: "professor",
      filename: "ProfessorDemo.sol",
      riskTier: "HIGH",
      summaryTag: "Reentrancy + Invariant Break",
      code: [
        "// SPDX-License-Identifier: MIT",
        "pragma solidity ^0.8.19;",
        "",
        "contract ProfessorDemo {",
        "    mapping(address => uint256) public balances;",
        "    uint256 public totalTracked;",
        "",
        "    function deposit() external payable {",
        "        balances[msg.sender] += msg.value;",
        "        totalTracked += msg.value;",
        "    }",
        "",
        "    function withdraw() external {",
        "        uint256 bal = balances[msg.sender];",
        "        require(bal > 0, \"Empty\");",
        "        (bool ok, ) = msg.sender.call{value: bal}(\"\");",
        "        require(ok, \"Transfer failed\");",
        "        balances[msg.sender] = 0;",
        "        totalTracked -= bal;",
        "    }",
        "",
        "    function echidna_balance_zero() public view returns (bool) {",
        "        return address(this).balance >= totalTracked;",
        "    }",
        "}"
      ],
      lineHighlights: {
        slither: { lines: [2, 16, 18, 19], severity: "high", tag: "Slither: reentrancy-eth (L16-19)" },
        features: { lines: [8, 16, 18], severity: "active", tag: "Features: external_call + state_after_call" },
        ml: { lines: [16, 18], severity: "high", tag: "ML Score: 22.8 >= 15 (HIGH)" },
        router: { lines: [16, 22], severity: "high", tag: "Route: FORK -> Mythril + Echidna" },
        mythril: { lines: [14, 16, 18], severity: "high", tag: "Mythril: SWC-107 Reentrancy SAT" },
        echidna: { lines: [22, 23], severity: "high", tag: "Echidna: echidna_balance_zero FALSIFIED" },
        merger: { lines: [16, 18, 22, 23], severity: "high", tag: "Verdict: 2 Exploits Confirmed" }
      },
      slither: {
        timeSec: 0.38,
        rawCount: 4,
        counts: { H: 2, M: 1, L: 1 },
        findings: [
          { detector: "reentrancy-eth", impact: "High", confidence: "Medium", lines: "13-20", desc: "Reentrancy in withdraw() before state write" },
          { detector: "reentrancy-benign", impact: "High", confidence: "Medium", lines: "16-19", desc: "totalTracked modified after external call" },
          { detector: "low-level-calls", impact: "Medium", confidence: "High", lines: "16", desc: "Low-level call to msg.sender" },
          { detector: "solc-version", impact: "Low", confidence: "High", lines: "2", desc: "Floating pragma ^0.8.19" }
        ]
      },
      features: {
        timeSec: 0.04,
        active: {
          has_reentrancy: 1.0,
          external_calls: 0.85,
          state_after_call: 1.0,
          payable_funcs: 0.65,
          low_level_call: 0.9,
          contract_complexity: 0.55
        },
        displayTags: [
          "has_reentrancy",
          "state_after_call",
          "low_level_call",
          "external_calls",
          "payable_funcs",
          "contract_complexity"
        ]
      },
      ml: {
        timeSec: 0.03,
        score: 22.8,
        maxScore: 30,
        tier: "HIGH",
        confidence: 0.96,
        topContributors: [
          { name: "has_reentrancy", val: 7.4 },
          { name: "state_after_call", val: 6.1 },
          { name: "low_level_call", val: 4.5 },
          { name: "external_calls", val: 2.9 },
          { name: "payable_funcs", val: 1.9 }
        ]
      },
      router: {
        mode: "DEEP_DUAL",
        label: "DEEP FORK // MYTHRIL + ECHIDNA",
        mythrilEnabled: true,
        echidnaEnabled: true,
        bypassed: false,
        savedBanner: null
      },
      mythril: {
        ran: true,
        mode: "Full Symbolic",
        timeSec: 14.2,
        solver: "Z3: SAT",
        pathsExplored: "12 / 12",
        swcHits: ["SWC-107"],
        treeNodes: [
          { id: 1, x: 50, y: 12, status: "root" },
          { id: 2, x: 26, y: 40, status: "safe" },
          { id: 3, x: 74, y: 40, status: "vuln" },
          { id: 4, x: 56, y: 74, status: "safe" },
          { id: 5, x: 88, y: 74, status: "sat" }
        ],
        details: [
          { swc: "SWC-107", title: "External Call To User-Supplied Address", line: 16, pc: "0x01a4", status: "CONFIRMED" },
          { swc: "SWC-107", title: "State Change After External Call", line: 18, pc: "0x01e8", status: "CONFIRMED" }
        ]
      },
      echidna: {
        ran: true,
        mode: "Property Fuzzing",
        timeSec: 8.6,
        targetTx: 2000,
        stoppedTx: 412,
        status: "FALSIFIED",
        property: "echidna_balance_zero()",
        coverage: [18, 34, 51, 68, 79, 86, 92, 94],
        counterexample: [
          "1. deposit{value: 1 ether}()",
          "2. withdraw() -> attacker.receive()",
          "3. [re-enter] withdraw() -> drain",
          "4. Assertion failed: balance < totalTracked"
        ]
      },
      merger: {
        timeSec: 0.05,
        rawFindings: 7,
        deduplicated: 4,
        confirmedExploits: 2,
        verdict: "CRITICAL EXPLOIT",
        dedupKeys: [
          { key: "(Slither+Mythril, SWC-107, ProfessorDemo)", sources: ["Slither", "Mythril"], severity: "HIGH", status: "CONFIRMED" },
          { key: "(Echidna, InvariantBreak, ProfessorDemo)", sources: ["Echidna"], severity: "HIGH", status: "FALSIFIED" },
          { key: "(Slither, low-level-calls, ProfessorDemo)", sources: ["Slither"], severity: "MEDIUM", status: "STATIC" },
          { key: "(Slither, solc-version, ProfessorDemo)", sources: ["Slither"], severity: "LOW", status: "INFO" }
        ]
      },
      timings: {
        hyscav: { slither: 0.38, ml: 0.07, mythril: 14.2, echidna: 8.6, total: 14.65, parallelDynamic: true },
        naive: { slither: 0.38, ml: 0.0, mythril: 14.2, echidna: 12.8, total: 27.38 }
      }
    },

    vault: {
      id: "vault",
      filename: "Vault.sol",
      riskTier: "HIGH",
      summaryTag: "Unchecked Call + Reentrancy",
      code: [
        "// SPDX-License-Identifier: MIT",
        "pragma solidity ^0.8.17;",
        "",
        "contract Vault {",
        "    mapping(address => uint256) public deposits;",
        "    address public guardian;",
        "",
        "    constructor() { guardian = msg.sender; }",
        "",
        "    function deposit() external payable {",
        "        deposits[msg.sender] += msg.value;",
        "    }",
        "",
        "    function withdraw(uint256 amount) external {",
        "        require(deposits[msg.sender] >= amount);",
        "        msg.sender.call{value: amount}(\"\");",
        "        deposits[msg.sender] -= amount;",
        "    }",
        "",
        "    function sweep(address payable to) external {",
        "        require(msg.sender == guardian);",
        "        to.call{value: address(this).balance}(\"\");",
        "    }",
        "",
        "    function echidna_solvency() public view returns (bool) {",
        "        return address(this).balance >= deposits[guardian];",
        "    }",
        "}"
      ],
      lineHighlights: {
        slither: { lines: [16, 17, 22], severity: "high", tag: "Slither: unchecked-lowlevel + reentrancy" },
        features: { lines: [16, 17, 22], severity: "active", tag: "Features: has_unchecked_call + has_reentrancy" },
        ml: { lines: [16, 22], severity: "high", tag: "ML Score: 25.1 >= 15 (HIGH)" },
        router: { lines: [16, 22], severity: "high", tag: "Route: FORK -> Mythril + Echidna" },
        mythril: { lines: [16, 17, 22], severity: "high", tag: "Mythril: SWC-104 & SWC-107 SAT" },
        echidna: { lines: [25, 26], severity: "high", tag: "Echidna: echidna_solvency FALSIFIED" },
        merger: { lines: [16, 17, 22, 26], severity: "high", tag: "Verdict: 2 Exploits Confirmed" }
      },
      slither: {
        timeSec: 0.44,
        rawCount: 5,
        counts: { H: 2, M: 2, L: 1 },
        findings: [
          { detector: "reentrancy-eth", impact: "High", confidence: "High", lines: "14-18", desc: "Reentrancy in Vault.withdraw()" },
          { detector: "unchecked-lowlevel", impact: "High", confidence: "High", lines: "16", desc: "Return value of call{value} ignored" },
          { detector: "unchecked-lowlevel", impact: "Medium", confidence: "High", lines: "22", desc: "Return value of sweep() call ignored" },
          { detector: "missing-zero-check", impact: "Medium", confidence: "Medium", lines: "20", desc: "to lacks zero-address check" },
          { detector: "solc-version", impact: "Low", confidence: "High", lines: "2", desc: "Outdated ^0.8.17" }
        ]
      },
      features: {
        timeSec: 0.05,
        active: {
          has_reentrancy: 1.0,
          has_unchecked_call: 1.0,
          external_calls: 0.95,
          state_after_call: 1.0,
          low_level_call: 1.0,
          payable_funcs: 0.6,
          contract_complexity: 0.68
        },
        displayTags: [
          "has_unchecked_call",
          "has_reentrancy",
          "state_after_call",
          "low_level_call",
          "external_calls",
          "contract_complexity"
        ]
      },
      ml: {
        timeSec: 0.03,
        score: 25.1,
        maxScore: 30,
        tier: "HIGH",
        confidence: 0.98,
        topContributors: [
          { name: "has_unchecked_call", val: 7.2 },
          { name: "has_reentrancy", val: 6.9 },
          { name: "state_after_call", val: 5.4 },
          { name: "low_level_call", val: 3.6 },
          { name: "external_calls", val: 2.0 }
        ]
      },
      router: {
        mode: "DEEP_DUAL",
        label: "DEEP FORK // MYTHRIL + ECHIDNA",
        mythrilEnabled: true,
        echidnaEnabled: true,
        bypassed: false,
        savedBanner: null
      },
      mythril: {
        ran: true,
        mode: "Full Symbolic",
        timeSec: 16.4,
        solver: "Z3: SAT",
        pathsExplored: "16 / 16",
        swcHits: ["SWC-104", "SWC-107"],
        treeNodes: [
          { id: 1, x: 50, y: 12, status: "root" },
          { id: 2, x: 24, y: 40, status: "vuln" },
          { id: 3, x: 76, y: 40, status: "vuln" },
          { id: 4, x: 18, y: 74, status: "sat" },
          { id: 5, x: 84, y: 74, status: "sat" }
        ],
        details: [
          { swc: "SWC-104", title: "Unchecked Call Return Value", line: 16, pc: "0x021c", status: "CONFIRMED" },
          { swc: "SWC-107", title: "Reentrancy via msg.sender.call", line: 17, pc: "0x0244", status: "CONFIRMED" }
        ]
      },
      echidna: {
        ran: true,
        mode: "Property Fuzzing",
        timeSec: 9.8,
        targetTx: 2000,
        stoppedTx: 685,
        status: "FALSIFIED",
        property: "echidna_solvency()",
        coverage: [20, 38, 55, 70, 81, 88, 91, 95],
        counterexample: [
          "1. deposit{value: 2 ether}()",
          "2. withdraw(2 ether) -> fallback()",
          "3. [re-enter] withdraw(2 ether)",
          "4. Invariant broken: balance < deposits[guardian]"
        ]
      },
      merger: {
        timeSec: 0.05,
        rawFindings: 9,
        deduplicated: 5,
        confirmedExploits: 2,
        verdict: "CRITICAL EXPLOIT",
        dedupKeys: [
          { key: "(Slither+Mythril, SWC-107, Vault)", sources: ["Slither", "Mythril"], severity: "HIGH", status: "CONFIRMED" },
          { key: "(Slither+Mythril, SWC-104, Vault)", sources: ["Slither", "Mythril"], severity: "HIGH", status: "CONFIRMED" },
          { key: "(Echidna, SolvencyBreak, Vault)", sources: ["Echidna"], severity: "HIGH", status: "FALSIFIED" },
          { key: "(Slither, missing-zero-check, Vault)", sources: ["Slither"], severity: "MEDIUM", status: "STATIC" },
          { key: "(Slither, solc-version, Vault)", sources: ["Slither"], severity: "LOW", status: "INFO" }
        ]
      },
      timings: {
        hyscav: { slither: 0.44, ml: 0.08, mythril: 16.4, echidna: 9.8, total: 16.97, parallelDynamic: true },
        naive: { slither: 0.44, ml: 0.0, mythril: 16.4, echidna: 14.3, total: 31.14 }
      }
    },

    txorigin: {
      id: "txorigin",
      filename: "TxOriginTest.sol",
      riskTier: "MEDIUM",
      summaryTag: "tx.origin Auth Flaw",
      code: [
        "// SPDX-License-Identifier: MIT",
        "pragma solidity ^0.8.20;",
        "",
        "contract TxOriginTest {",
        "    address public owner;",
        "",
        "    constructor() payable {",
        "        owner = msg.sender;",
        "    }",
        "",
        "    function transferAll(address payable dest) external {",
        "        require(tx.origin == owner, \"Unauthorized\");",
        "        (bool sent, ) = dest.call{value: address(this).balance}(\"\");",
        "        require(sent, \"Failed\");",
        "    }",
        "",
        "    function updateOwner(address nextOwner) external {",
        "        require(tx.origin == owner, \"Unauthorized\");",
        "        owner = nextOwner;",
        "    }",
        "",
        "    receive() external payable {}",
        "}"
      ],
      lineHighlights: {
        slither: { lines: [12, 18], severity: "medium", tag: "Slither: tx-origin (L12, L18)" },
        features: { lines: [12, 13, 18], severity: "active", tag: "Features: has_tx_origin + external_calls" },
        ml: { lines: [12, 18], severity: "medium", tag: "ML Score: 9.4 in [5..15) (MEDIUM)" },
        router: { lines: [12, 18], severity: "medium", tag: "Route: TARGETED Mythril (Skip Echidna)" },
        mythril: { lines: [12, 13, 18], severity: "medium", tag: "Mythril: SWC-115 Phishing Path SAT" },
        echidna: { lines: [], severity: "bypass", tag: "Echidna: BYPASSED (Targeted Mode)" },
        merger: { lines: [12, 18], severity: "medium", tag: "Verdict: 1 Auth Flaw Confirmed" }
      },
      slither: {
        timeSec: 0.31,
        rawCount: 3,
        counts: { H: 0, M: 2, L: 1 },
        findings: [
          { detector: "tx-origin", impact: "Medium", confidence: "High", lines: "12", desc: "transferAll() uses tx.origin for authorization" },
          { detector: "tx-origin", impact: "Medium", confidence: "High", lines: "18", desc: "updateOwner() uses tx.origin for authorization" },
          { detector: "low-level-calls", impact: "Low", confidence: "High", lines: "13", desc: "Low-level call in transferAll()" }
        ]
      },
      features: {
        timeSec: 0.03,
        active: {
          has_tx_origin: 1.0,
          external_calls: 0.45,
          low_level_call: 0.4,
          payable_funcs: 0.35,
          contract_complexity: 0.32
        },
        displayTags: [
          "has_tx_origin",
          "external_calls",
          "low_level_call",
          "payable_funcs",
          "contract_complexity"
        ]
      },
      ml: {
        timeSec: 0.02,
        score: 9.4,
        maxScore: 30,
        tier: "MEDIUM",
        confidence: 0.91,
        topContributors: [
          { name: "has_tx_origin", val: 5.8 },
          { name: "external_calls", val: 1.6 },
          { name: "low_level_call", val: 1.1 },
          { name: "contract_complexity", val: 0.9 }
        ]
      },
      router: {
        mode: "TARGETED_SINGLE",
        label: "TARGETED // MYTHRIL ONLY (SWC-115)",
        mythrilEnabled: true,
        echidnaEnabled: false,
        bypassed: false,
        savedBanner: "ECHIDNA SKIPPED // -56% TIME"
      },
      mythril: {
        ran: true,
        mode: "Targeted SWC-115",
        timeSec: 4.9,
        solver: "Z3: SAT",
        pathsExplored: "5 / 5",
        swcHits: ["SWC-115"],
        treeNodes: [
          { id: 1, x: 50, y: 12, status: "root" },
          { id: 2, x: 30, y: 44, status: "safe" },
          { id: 3, x: 70, y: 44, status: "vuln" },
          { id: 4, x: 70, y: 76, status: "sat" }
        ],
        details: [
          { swc: "SWC-115", title: "Authorization through tx.origin", line: 12, pc: "0x00f2", status: "CONFIRMED" }
        ]
      },
      echidna: {
        ran: false,
        mode: "Bypassed",
        timeSec: 0.0,
        targetTx: 2000,
        stoppedTx: 0,
        status: "SKIPPED",
        property: "N/A (Targeted Static+Symbolic)",
        coverage: [],
        counterexample: ["Skipped by Decision Engine: ML tier MEDIUM routes only to targeted Mythril SWC-115 check."]
      },
      merger: {
        timeSec: 0.03,
        rawFindings: 4,
        deduplicated: 2,
        confirmedExploits: 1,
        verdict: "MEDIUM RISK",
        dedupKeys: [
          { key: "(Slither+Mythril, SWC-115, TxOriginTest)", sources: ["Slither", "Mythril"], severity: "MEDIUM", status: "CONFIRMED" },
          { key: "(Slither, low-level-calls, TxOriginTest)", sources: ["Slither"], severity: "LOW", status: "INFO" }
        ]
      },
      timings: {
        hyscav: { slither: 0.31, ml: 0.05, mythril: 4.9, echidna: 0.0, total: 5.29, parallelDynamic: false },
        naive: { slither: 0.31, ml: 0.0, mythril: 12.1, echidna: 12.2, total: 24.61 }
      }
    },

    safetoken: {
      id: "safetoken",
      filename: "SafeToken.sol",
      riskTier: "LOW",
      summaryTag: "Clean ERC20-Style Contract",
      code: [
        "// SPDX-License-Identifier: MIT",
        "pragma solidity ^0.8.20;",
        "",
        "contract SafeToken {",
        "    string public constant name = \"SafeToken\";",
        "    uint256 public totalSupply;",
        "    mapping(address => uint256) public balanceOf;",
        "",
        "    event Transfer(address indexed from, address indexed to, uint256 val);",
        "",
        "    constructor(uint256 initialSupply) {",
        "        totalSupply = initialSupply;",
        "        balanceOf[msg.sender] = initialSupply;",
        "    }",
        "",
        "    function transfer(address to, uint256 amount) external returns (bool) {",
        "        require(to != address(0), \"Zero address\");",
        "        require(balanceOf[msg.sender] >= amount, \"Insufficient\");",
        "        balanceOf[msg.sender] -= amount;",
        "        balanceOf[to] += amount;",
        "        emit Transfer(msg.sender, to, amount);",
        "        return true;",
        "    }",
        "}"
      ],
      lineHighlights: {
        slither: { lines: [16, 17, 18, 19, 20], severity: "low", tag: "Slither: 0 H / 0 M / 1 Info" },
        features: { lines: [19, 20], severity: "low", tag: "Features: 0 critical flags active" },
        ml: { lines: [], severity: "low", tag: "ML Score: 1.8 < 5.0 (LOW)" },
        router: { lines: [], severity: "low", tag: "Route: BYPASS -> Direct to Report" },
        mythril: { lines: [], severity: "bypass", tag: "Mythril: BYPASSED (0.00s)" },
        echidna: { lines: [], severity: "bypass", tag: "Echidna: BYPASSED (0.00s)" },
        merger: { lines: [17, 18, 19, 20], severity: "low", tag: "Verdict: SAFE / VERIFIED" }
      },
      slither: {
        timeSec: 0.41,
        rawCount: 1,
        counts: { H: 0, M: 0, L: 1 },
        findings: [
          { detector: "constable-states", impact: "Low", confidence: "High", lines: "5", desc: "Informational naming/visibility check only" }
        ]
      },
      features: {
        timeSec: 0.03,
        active: {
          contract_complexity: 0.22
        },
        displayTags: [
          "contract_complexity"
        ]
      },
      ml: {
        timeSec: 0.02,
        score: 1.8,
        maxScore: 30,
        tier: "LOW",
        confidence: 0.97,
        topContributors: [
          { name: "contract_complexity", val: 1.2 },
          { name: "all_risk_flags_zero", val: 0.6 }
        ]
      },
      router: {
        mode: "BYPASS_DIRECT",
        label: "BYPASS // DIRECT TO REPORT",
        mythrilEnabled: false,
        echidnaEnabled: false,
        bypassed: true,
        savedBanner: "SAVED ~98% TIME"
      },
      mythril: {
        ran: false,
        mode: "Bypassed",
        timeSec: 0.0,
        solver: "BYPASSED",
        pathsExplored: "0 / 0",
        swcHits: [],
        treeNodes: [],
        details: []
      },
      echidna: {
        ran: false,
        mode: "Bypassed",
        timeSec: 0.0,
        targetTx: 2000,
        stoppedTx: 0,
        status: "BYPASSED",
        property: "Skipped (ML Risk < 5.0)",
        coverage: [],
        counterexample: ["Bypassed completely. Static + ML triage confirmed low risk profile."]
      },
      merger: {
        timeSec: 0.02,
        rawFindings: 1,
        deduplicated: 1,
        confirmedExploits: 0,
        verdict: "SAFE / VERIFIED",
        dedupKeys: [
          { key: "(Slither, informational, SafeToken)", sources: ["Slither"], severity: "LOW", status: "INFO" }
        ]
      },
      timings: {
        hyscav: { slither: 0.41, ml: 0.05, mythril: 0.0, echidna: 0.0, total: 0.48, parallelDynamic: false },
        naive: { slither: 0.41, ml: 0.0, mythril: 11.4, echidna: 12.1, total: 23.91 }
      }
    }
  }
};
