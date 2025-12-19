use anchor_lang::prelude::*;
use crate::*;
use anchor_spl::{token_interface::{TokenAccount, TokenInterface, TransferChecked, Mint}};

#[derive(Accounts)]
#[instruction(_id: u64)]
pub struct SyncContract<'info> {
    #[account(
        mut,
        token::mint = pc_mint,
        token::authority = contract.owner,
        token::token_program = token_program,
        constraint = user_token_account.owner == contract.owner,
    )]
    pub user_token_account: InterfaceAccount<'info, TokenAccount>,

    #[account(
        mut,
        seeds = [PERPETUAL_CONTRACT_SEED, market.key().as_ref(), contract.owner.as_ref(), _id.to_le_bytes().as_ref()],
        bump
    )]
    pub contract: Account<'info, PerpetualContract>,

    #[account(
        mut,
        seeds = [MARKET_SEED, coin_mint.key().as_ref(), pc_mint.key().as_ref()],
        bump
    )]
    pub market: Account<'info, Market>,

    // vault contracts for this market
    #[account(
        mut,
        token::mint = market.pc_mint,
        token::authority = market,
        token::token_program = token_program,
        seeds = [COLLATERAL_VAULT_SEED, market.key().as_ref()],
        bump
    )]
    pub collateral_vault: InterfaceAccount<'info, TokenAccount>,

    #[account(
        mut,
        token::mint = market.pc_mint,
        token::authority = market,
        token::token_program = token_program,
        seeds = [MARGIN_VAULT_SEED, market.key().as_ref()],
        bump
    )]
    pub margin_vault: InterfaceAccount<'info, TokenAccount>,
    pub token_program: Interface<'info, TokenInterface>,

    #[account(constraint = coin_vault.key() == market.coin_vault.key())]
    pub coin_vault: InterfaceAccount<'info, TokenAccount>,
    #[account(constraint = coin_mint.key() == coin_vault.mint.key())]
    pub coin_mint: InterfaceAccount<'info, Mint>,
    #[account(constraint = pc_vault.key() == market.pc_vault.key())]
    pub pc_vault: InterfaceAccount<'info, TokenAccount>,
    #[account(constraint = pc_mint.key() == pc_vault.mint.key())]
    pub pc_mint: InterfaceAccount<'info, Mint>,
}

impl SyncContract<'_> {
    pub fn sync_contract(
        ctx: Context<SyncContract>,
        _id: u64
    ) -> Result<()> {
        let market = &mut ctx.accounts.market;
        let coin_vault = &ctx.accounts.coin_vault;
        let pc_vault = &ctx.accounts.pc_vault;
        let token_program = &ctx.accounts.token_program;
        let margin_vault = &ctx.accounts.margin_vault;
        let collateral_vault = &ctx.accounts.collateral_vault;
        let contract = &mut ctx.accounts.contract;
        let pc_mint =  &ctx.accounts.pc_mint;
        let coin_mint =  &ctx.accounts.coin_mint;

        let market_bump = ctx.bumps.market;
        let coin_mint_key = coin_mint.key();
        let pc_mint_key = pc_mint.key();

        // per-vault seeds (can't have it in the if block due to references being dropped)
        let market_seeds: &[&[&[u8]]] = &[&[MARKET_SEED, coin_mint_key.as_ref(), pc_mint_key.as_ref(), &[market_bump]]];

        if collateral_vault.amount == 0 {
            let user_token_account = &ctx.accounts.user_token_account;

            // return capital to user from margin vault
            let transfer_cpi_accounts = TransferChecked {
                from: margin_vault.to_account_info(),
                to: user_token_account.to_account_info(),
                mint: pc_mint.to_account_info(),
                authority: market.to_account_info(),
            };

            transfer_tokens(
                token_program.to_account_info(),
                transfer_cpi_accounts,
                contract.margin,
                pc_mint.decimals,
                Some(market_seeds)
            )?;

            msg!("Capital returned to user due to collateral vault being empty. Amount: {}", margin_vault.amount);

            return Ok(());
        }

        let current_price = calculate_current_price(coin_vault.amount, pc_vault.amount, coin_mint.decimals);
        let mut delta = compute_contract_delta(contract, current_price, pc_mint.decimals);

        msg!("Contract delta: {} at price: {}", delta, current_price);

        if delta == 0 {  return Ok(());  }

        msg!("Contract margin before sync: {}", contract.margin);

        // set new value for contract margin and price
        contract.margin = contract.margin.checked_add_signed(delta).unwrap();
        contract.last_synced_price = current_price;

        // if delta is negative, the contract is losing
        // - hence, overall collateral (longs) is increased in the market
        // - hence, delta flows from margin vault to collateral vault

        // if delta is positive, the contract is profitable
        // - hence, overall margin (shorts) is increased in the market
        // - hence, delta flows from collateral vault to margin vault

        let transfer_cpi_accounts;

        if delta < 0 {
            transfer_cpi_accounts = TransferChecked {
                from: margin_vault.to_account_info(),
                to: collateral_vault.to_account_info(),
                mint: pc_mint.to_account_info(),
                authority: market.to_account_info(),
            };
        } else {
            // if there is not enough in collateral vault, transfer the max amount possible
            delta = std::cmp::min(delta, collateral_vault.amount as i64);
            transfer_cpi_accounts = TransferChecked {
                from: collateral_vault.to_account_info(),
                to: margin_vault.to_account_info(),
                mint: pc_mint.to_account_info(),
                authority: market.to_account_info(),
            };
        };

        transfer_tokens(
            token_program.to_account_info(), 
            transfer_cpi_accounts, 
            delta.abs().try_into().unwrap(), 
            pc_mint.decimals, 
            Some(market_seeds)
        )?;
        
        msg!("Contract synced. New margin: {}", contract.margin);

        Ok(())
    }
}
