// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

/// @notice Simple tamper-evident audit trail for anchoring off-chain records.
/// Store the hash (e.g., keccak256) of an off-chain document and an optional attestation.
contract AuditTrail {
    address public admin;
    uint256 public entryCount;

    struct Entry {
        bytes32 docHash;      // keccak256 or sha256 truncated to bytes32
        address attester;     // who attested
        uint256 ts;           // block.timestamp
        string metadata;      // optional short metadata (ipfs CID, doc type)
    }

    mapping(uint256 => Entry) public entries;

    event Anchored(uint256 indexed id, bytes32 docHash, address indexed attester, uint256 ts, string metadata);

    modifier onlyAdmin() {
        require(msg.sender == admin, "only admin");
        _;
    }

    constructor(address _admin) {
        admin = _admin == address(0) ? msg.sender : _admin;
    }

    /// Anchor a document hash on-chain
    function anchor(bytes32 docHash, string calldata metadata) external returns (uint256) {
        // allow anyone to anchor, but admin can also anchor on behalf of org
        uint256 id = ++entryCount;
        entries[id] = Entry({docHash: docHash, attester: msg.sender, ts: block.timestamp, metadata: metadata});
        emit Anchored(id, docHash, msg.sender, block.timestamp, metadata);
        return id;
    }

    /// Admin can correct metadata (but never change docHash) — keeps immutability of actual hash.
    function updateMetadata(uint256 id, string calldata newMeta) external onlyAdmin {
        require(id > 0 && id <= entryCount, "invalid id");
        entries[id].metadata = newMeta;
        // emit event for audit trail
        emit Anchored(id, entries[id].docHash, entries[id].attester, entries[id].ts, newMeta);
    }
}
