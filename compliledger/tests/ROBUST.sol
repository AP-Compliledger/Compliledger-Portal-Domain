// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

/// @notice Minimal, compliance-minded token-ish contract.
/// - Owner/admin can add/remove KYC-verified addresses
/// - Transfers blocked unless both parties are KYC'd (configurable)
/// - Pausable emergency stop
contract ComplianceToken {
    string public name = "ComplianceToken";
    string public symbol = "CTKN";
    uint8 public decimals = 18;
    uint256 public totalSupply;

    address public admin;
    bool public transfersRequireKYC = true;
    bool public paused;

    mapping(address => uint256) public balanceOf;
    mapping(address => bool) public kycVerified;
    mapping(address => mapping(address => uint256)) public allowance;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);
    event KYCUpdated(address indexed who, bool status, address indexed changedBy);
    event Paused(address indexed by, bool isPaused);
    event AdminChanged(address indexed previousAdmin, address indexed newAdmin);

    modifier onlyAdmin() {
        require(msg.sender == admin, "only admin");
        _;
    }
    modifier notPaused() {
        require(!paused, "paused");
        _;
    }

    constructor(uint256 _initialMint, address _admin) {
        admin = _admin == address(0) ? msg.sender : _admin;
        _mint(admin, _initialMint);
    }

    function changeAdmin(address newAdmin) external onlyAdmin {
        require(newAdmin != address(0), "zero");
        emit AdminChanged(admin, newAdmin);
        admin = newAdmin;
    }

    function setKYC(address who, bool status) external onlyAdmin {
        kycVerified[who] = status;
        emit KYCUpdated(who, status, msg.sender);
    }

    function setTransfersRequireKYC(bool v) external onlyAdmin {
        transfersRequireKYC = v;
    }

    function pause(bool v) external onlyAdmin {
        paused = v;
        emit Paused(msg.sender, v);
    }

    function transfer(address to, uint256 amount) external notPaused returns (bool) {
        _transfer(msg.sender, to, amount);
        return true;
    }

    function approve(address spender, uint256 amount) external notPaused returns (bool) {
        allowance[msg.sender][spender] = amount;
        emit Approval(msg.sender, spender, amount);
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external notPaused returns (bool) {
        uint256 allowed = allowance[from][msg.sender];
        require(allowed >= amount, "allowance");
        allowance[from][msg.sender] = allowed - amount;
        _transfer(from, to, amount);
        return true;
    }

    // Internal transfer with KYC checks
    function _transfer(address from, address to, uint256 amount) internal {
        require(balanceOf[from] >= amount, "insufficient");
        if (transfersRequireKYC) {
            require(kycVerified[from] && kycVerified[to], "kyc required");
        }
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
        emit Transfer(from, to, amount);
    }

    function _mint(address to, uint256 amount) internal {
        totalSupply += amount;
        balanceOf[to] += amount;
        emit Transfer(address(0), to, amount);
    }
}
