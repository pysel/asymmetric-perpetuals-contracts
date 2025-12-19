use anchor_lang::prelude::*;
use crate::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface, TransferChecked};

#[derive(Accounts)]
#[instruction(_id: u64)]
pub struct CloseContract<'info> {
    #[account(
        mut,
        seeds = [PERPETUAL_CONTRACT_SEED, market.key().as_ref(), user.key().as_ref(), _id.to_le_bytes().as_ref()],
        bump,
        close = user,
        constraint = contract.owner == user.key(),
    )]
    pub contract: Account<'info, PerpetualContract>,
    
    #[account(mut)]
    pub user: Signer<'info>,
    #[account(
        mut,
        token::mint = pc_mint,
        token::authority = user,
        token::token_program = token_program,
    )]
    pub user_token_account: InterfaceAccount<'info, TokenAccount>,

    #[account(
        mut,
        seeds = [MARKET_SEED, coin_mint.key().as_ref(), pc_mint.key().as_ref()],
        bump
    )]
    pub market: Account<'info, Market>,
    #[account(
        mut,
        token::mint = pc_mint,
        token::authority = market,
        seeds = [MARGIN_VAULT_SEED, market.key().as_ref()],
        bump
    )]
    pub margin_vault: InterfaceAccount<'info, TokenAccount>,

    #[account(constraint = coin_vault.key() == market.coin_vault.key())]
    pub coin_vault: InterfaceAccount<'info, TokenAccount>,
    #[account(constraint = pc_vault.key() == market.pc_vault.key())]
    pub pc_vault: InterfaceAccount<'info, TokenAccount>,
    #[account(constraint = coin_mint.key() == coin_vault.mint.key())]
    pub coin_mint: InterfaceAccount<'info, Mint>,
    #[account(constraint = pc_mint.key() == pc_vault.mint.key())]
    pub pc_mint: InterfaceAccount<'info, Mint>,

    pub token_program: Interface<'info, TokenInterface>,
}

impl CloseContract<'_> {
    /// Returns the i128 delta which specifies the amount of sol required to pay/charge the user (neg = charge, pos = pay)
    pub fn close_contract(
        ctx: Context<CloseContract>,
        _id: u64,
    ) -> Result<()> {
        // get relevant accounts
        let market = &ctx.accounts.market;
        let contract = &ctx.accounts.contract;
        let coin_vault = &ctx.accounts.coin_vault;
        let coin_mint = &ctx.accounts.coin_mint;
        let pc_vault = &ctx.accounts.pc_vault;
        let pc_mint =  &ctx.accounts.pc_mint;
        let user_token_account = &ctx.accounts.user_token_account;
        let margin_vault = &ctx.accounts.margin_vault;
        let token_program = &ctx.accounts.token_program;
        
        // get bump for CPI with signer
        let market_bump = ctx.bumps.market;
        // let market_key = market.key();
        let coin_mint_key = coin_mint.key();
        let pc_mint_key = pc_mint.key();

        let current_price: u64 = calculate_current_price(coin_vault.amount, pc_vault.amount, coin_mint.decimals);
        let delta = compute_contract_delta(&ctx.accounts.contract, current_price, pc_mint.decimals);
        let user_remaining_margin = contract.margin.checked_add_signed(delta).unwrap();
        
        msg!("Contract closed with delta: {}", delta);

        // transfer cpi accounts
        let transfer_cpi_accounts = TransferChecked {
            from: margin_vault.to_account_info(),
            to: user_token_account.to_account_info(),
            mint: pc_mint.to_account_info(),
            authority: market.to_account_info(),
        };

        let market_seeds: &[&[&[u8]]] = &[&[MARKET_SEED, coin_mint_key.as_ref(), pc_mint_key.as_ref(), &[market_bump]]];

        if user_remaining_margin != 0 && margin_vault.amount >= user_remaining_margin {
            transfer_tokens(
                token_program.to_account_info(), 
                transfer_cpi_accounts, 
                user_remaining_margin, 
                pc_mint.decimals, 
                Some(market_seeds)
            )?;

            msg!("CPI Call finished. User received {}", user_remaining_margin);
        }

        Ok(())
    }
}
