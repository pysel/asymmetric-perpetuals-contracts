use anchor_lang::prelude::*;

declare_id!("Hr2Ee9vTUfcozUdwPzF4z8TWxCybGNCunncN3WoifKQR");

pub mod instructions;
pub mod state;
pub mod utils;

pub use instructions::*;
pub use state::*;
pub use utils::*;

#[program]
pub mod market {
    use super::*;

    pub fn initialize(ctx: Context<Initialize>) -> Result<()> {
        Initialize::initialize(ctx)
    }

    pub fn add_contract(ctx: Context<AddContract>, id: u64, margin: u64) -> Result<()> {
        AddContract::add_contract(ctx, id, margin)
    }

    pub fn close_contract(ctx: Context<CloseContract>, id: u64) -> Result<()> {
        CloseContract::close_contract(ctx, id)
    }

    pub fn sync_contract(ctx: Context<SyncContract>, id: u64) -> Result<()> {
        SyncContract::sync_contract(ctx, id)
    }

    pub fn provide_liquidity(ctx: Context<ProvideLiquidity>, collateral: u64) -> Result<()> {
        ProvideLiquidity::provide_liquidity(ctx, collateral)
    }

    pub fn provide_liquidity_initial(ctx: Context<ProvideLiquidityInitial>, collateral: u64, offset: u64) -> Result<()> {
        ProvideLiquidityInitial::provide_liquidity_initial(ctx, collateral, offset)
    }

    pub fn withdraw_liquidity(ctx: Context<WithdrawLiquidity>) -> Result<()> {
        WithdrawLiquidity::withdraw_liquidity(ctx)
    }
}

#[error_code]
pub enum ErrorCodeMarket {
    #[msg("Unauthorized market")]
    UnauthorizedMarket,
    #[msg("Invalid initial collateral: must be greater than zero.")]
    InvalidInitialCollateral,
    #[msg("Invalid offset: must be greater than zero.")]
    InvalidOffset,
    #[msg("Unauthorized: You are not the owner of this contract.")]
    Unauthorized,
    #[msg("Invalid Market: The provided market does not match the engine's market.")]
    InvalidMarket,
    #[msg("Invalid Margin: Margin must be greater than zero.")]
    InvalidMargin,
    #[msg("Invalid Collateral: Collateral must be greater than zero.")]
    InvalidCollateral,
    #[msg("Collateral Vault is Empty: Use provide_liquidity_initial to provide initial liquidity")]
    CollateralVaultIsEmpty,
    #[msg("Collateral Vault is NOT Empty: Use provide_liquidity to provide liquidity")]
    CollateralVaultIsNotEmpty,
    #[msg("User Doesn't Own Shares in this market")]
    NothingToWithdraw,
}
