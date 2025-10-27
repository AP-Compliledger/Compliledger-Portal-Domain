pragma solidity ^0.8.20;

import "@openzeppelin/contracts/security/ReentrancyGuard.sol";

/**
 * @title EtherVault
 * @dev A simple vault for depositing and withdrawing Ether securely.
 * This contract allows users to deposit Ether and later withdraw it. It uses
 * OpenZeppelin's ReentrancyGuard to protect against re-entrancy attacks during
 * withdrawals. Balances are tracked internally for each user.
 */
contract EtherVault is ReentrancyGuard {
    /**
     * @dev Mapping from an address to its balance in wei.
     */
    mapping(address => uint256) private _balances;

    /**
     * @dev Emitted when an account deposits Ether into the vault.
     * @param account The address that deposited the Ether.
     * @param amount The amount of Ether deposited, in wei.
     */
    event Deposited(address indexed account, uint256 amount);

    /**
     * @dev Emitted when an account withdraws Ether from the vault.
     * @param account The address that withdrew the Ether.
     * @param amount The amount of Ether withdrawn, in wei.
     */
    event Withdrawn(address indexed account, uint256 amount);

    /**
     * @dev The constructor is intentionally left empty as per the requirements.
     */
    constructor() {
        // EMPTY CONSTRUCTOR
    }

    /**
     * @dev Deposits the sent Ether (`msg.value`) into the caller's balance.
     * Emits a {Deposited} event.
     * Requirements:
     * - The deposit amount must be greater than zero.
     */
    function deposit() public payable {
        uint256 amount = msg.value;
        require(amount > 0, "EtherVault: Deposit amount must be greater than zero");

        _balances[msg.sender] += amount;
        emit Deposited(msg.sender, amount);
    }

    /**
     * @dev Withdraws a specified amount of Ether from the caller's balance.
     * The function is protected against re-entrancy attacks using the `nonReentrant`
     * modifier and by following the Checks-Effects-Interactions pattern.
     * @param amount The amount of Ether to withdraw, in wei.
     * Emits a {Withdrawn} event.
     * Requirements:
     * - The caller must have a balance sufficient for the withdrawal.
     * - The withdrawal amount must be greater than zero.
     */
    function withdraw(uint256 amount) public nonReentrant {
        uint256 userBalance = _balances[msg.sender];
        require(userBalance >= amount, "EtherVault: Insufficient balance");
        require(amount > 0, "EtherVault: Withdraw amount must be greater than zero");

        // Checks-Effects-Interactions Pattern:
        // Effect: Update state before the external call to prevent re-entrancy.
        _balances[msg.sender] = userBalance - amount;

        emit Withdrawn(msg.sender, amount);

        // Interaction: Send the Ether to the caller.
        (bool success, ) = msg.sender.call{value: amount}("");
        require(success, "EtherVault: Failed to send Ether");
    }

    /**
     * @dev Returns the Ether balance of the caller (`msg.sender`) within the vault.
     * @return The balance in wei.
     */
    function balance() public view returns (uint256) {
        return _balances[msg.sender];
    }

    /**
     * @dev Returns the Ether balance of a specified account within the vault.
     * @param account The address of the account to query.
     * @return The balance in wei.
     */
    function balanceOf(address account) public view returns (uint256) {
        return _balances[account];
    }
}
