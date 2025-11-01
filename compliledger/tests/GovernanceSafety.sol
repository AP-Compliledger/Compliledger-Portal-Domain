// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

/// @notice Minimal multisig + timelock for critical admin actions.
/// Not a full multisig library — intended as a compact pattern to require multiple approvals.
contract GovernanceSafety {
    address[] public approvers;
    uint256 public threshold;       // number of approvals required
    mapping(bytes32 => mapping(address => bool)) public approvedBy; // action => approver => bool
    mapping(bytes32 => uint256) public approvalCount;
    mapping(bytes32 => uint256) public scheduledAt;
    uint256 public timelockSeconds = 1 days;

    event Scheduled(bytes32 indexed action, uint256 scheduledAt);
    event Approved(bytes32 indexed action, address indexed approver, uint256 count);
    event Executed(bytes32 indexed action);

    modifier onlyApprover() {
        bool isApp = false;
        for (uint i=0;i<approvers.length;i++) {
            if (approvers[i] == msg.sender) { isApp = true; break; }
        }
        require(isApp, "only approver");
        _;
    }

    constructor(address[] memory _approvers, uint256 _threshold) {
        require(_approvers.length >= _threshold && _threshold > 0, "bad params");
        approvers = _approvers;
        threshold = _threshold;
    }

    // schedule an action (hash of calldata or descriptive string)
    function schedule(bytes32 action) external onlyApprover {
        scheduledAt[action] = block.timestamp + timelockSeconds;
        approvalCount[action] = 0;
        emit Scheduled(action, scheduledAt[action]);
    }

    function approve(bytes32 action) external onlyApprover {
        require(scheduledAt[action] != 0, "not scheduled");
        require(!approvedBy[action][msg.sender], "already");
        approvedBy[action][msg.sender] = true;
        approvalCount[action] += 1;
        emit Approved(action, msg.sender, approvalCount[action]);
    }

    // anyone can call execute after timelock & approvals are satisfied
    function execute(bytes32 action) external {
        require(scheduledAt[action] != 0, "not scheduled");
        require(block.timestamp >= scheduledAt[action], "timelock");
        require(approvalCount[action] >= threshold, "insufficient approvals");
        // NOTE: actual execution must be implemented off-chain or via delegatecall pattern
        // Here we only emit event to signal execution readiness.
        delete scheduledAt[action];
        emit Executed(action);
    }

    // convenience helper to compute action hash: keccak256(abi.encodePacked(target, data, nonce))
    function actionHash(address target, bytes calldata data, uint256 nonce) public pure returns (bytes32) {
        return keccak256(abi.encodePacked(target, data, nonce));
    }
}
