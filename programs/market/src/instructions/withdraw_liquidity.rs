use anchor_lang::prelude::*;
use crate::*;
use anchor_spl::{token_interface::{Mint, Burn, TokenAccount, TokenInterface, TransferChecked}};

#[derive(Accounts)]
pub struct WithdrawLiquidity<'info> {
    // user-related fields
    #[account(mut)]
    pub user: Signer<'info>,
    #[account(
        mut,
        token::mint = pc_mint, // because pc = quote, all contracts are margined with quote tokens (ex: solana, or usdc)
        token::authority = user,
        token::token_program = token_program,
    )]
    pub user_token_account: InterfaceAccount<'info, TokenAccount>,

    #[account(
        mut,
        token::mint = shares_mint,
        token::authority = user,
        seeds = [SHARES_VAULT_SEED, market.key().as_ref(), user.key().as_ref()],
        bump,
    )]
    pub user_shares_vault: InterfaceAccount<'info, TokenAccount>,
    
    // market-related fields
    #[account(
        mut,
        seeds = [MARKET_SEED, market.coin_mint.key().as_ref(), pc_mint.key().as_ref()],
        bump
    )]
    pub market: Account<'info, Market>,

    #[account(
        mut,
        token::mint = pc_mint,
        token::authority = market,
        seeds = [COLLATERAL_VAULT_SEED, market.key().as_ref()],
        bump
    )]
    pub collateral_vault: InterfaceAccount<'info, TokenAccount>,

    #[account(
        mut,
        mint::decimals = pc_mint.decimals, 
        mint::authority = market,
        mint::freeze_authority = market,
        seeds = [SHARES_MINT_SEED, market.key().as_ref()],
        bump
    )]
    pub shares_mint: InterfaceAccount<'info, Mint>,

    // underlying assets fields
    #[account(constraint = coin_vault.key() == market.coin_vault.key())]
    pub coin_vault: InterfaceAccount<'info, TokenAccount>,
    #[account(constraint = pc_vault.key() == market.pc_vault.key())]
    pub pc_vault: InterfaceAccount<'info, TokenAccount>,
    #[account(constraint = pc_mint.key() == pc_vault.mint.key())]
    pub pc_mint: InterfaceAccount<'info, Mint>,

    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}

impl WithdrawLiquidity<'_> {
    pub fn withdraw_liquidity(
        ctx: Context<WithdrawLiquidity>,
    ) -> Result<()> {
        // extract accounts
        let market = &mut ctx.accounts.market;
        let coin_vault = &ctx.accounts.coin_vault;
        let pc_vault = &ctx.accounts.pc_vault;
        let pc_mint = &ctx.accounts.pc_mint;
        let shares_mint = &ctx.accounts.shares_mint;
        let user_token_account = &ctx.accounts.user_token_account;
        let user_shares_vault = &ctx.accounts.user_shares_vault;
        let collateral_vault = &ctx.accounts.collateral_vault;
        let token_program = &ctx.accounts.token_program;
        let user = &ctx.accounts.user;

        let scaler = 10u64.pow(pc_mint.decimals.into());
        let user_ownership_fraction = user_shares_vault.amount
            .checked_mul(scaler)
            .unwrap()
            .checked_div(shares_mint.supply)
            .unwrap();

        require!(user_ownership_fraction > 0, ErrorCodeMarket::NothingToWithdraw);
        
        let collateral_owed_to_user = collateral_vault.amount
            .checked_mul(user_ownership_fraction)
            .unwrap()
            .checked_div(scaler)
            .unwrap();

        msg!("Returning collateral to user. Amount: {}", collateral_owed_to_user);
        
        // transfer user's fund from collateral vault
        let transfer_cpi_accounts = TransferChecked {
            from: collateral_vault.to_account_info(),
            to: user_token_account.to_account_info(),
            mint: pc_mint.to_account_info(),
            authority: market.to_account_info(),
        };

        let market_bump = ctx.bumps.market;
        let coin_mint_key = &market.coin_mint;
        let pc_mint_key = &market.pc_mint;

        let market_seeds: &[&[&[u8]]] = &[&[MARKET_SEED, coin_mint_key.as_ref(), pc_mint_key.as_ref(), &[market_bump]]];

        msg!("Debug: collateral vault before transfer: {}", collateral_vault.amount);
        
        transfer_tokens(
            token_program.to_account_info(),
            transfer_cpi_accounts,
            collateral_owed_to_user,
            pc_mint.decimals,
            Some(market_seeds)
        )?;

        // burn user's shares
        let burn_cpi_accounts = Burn {
            mint: shares_mint.to_account_info(),
            from: user_shares_vault.to_account_info(),
            authority: user.to_account_info(),
        };

        burn_tokens(
            token_program.to_account_info(), 
            burn_cpi_accounts, 
            user_shares_vault.amount, 
            None
        )?;

        Ok(())
    }
}
