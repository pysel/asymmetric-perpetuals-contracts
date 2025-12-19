use anchor_lang::prelude::*;
use anchor_lang::solana_program::pubkey::Pubkey;
use anchor_lang::{AnchorDeserialize, AnchorSerialize};
use std::fmt::Display;

pub const PERPETUAL_CONTRACT_SEED: &[u8] = b"perpetual_contract";
pub const USER_ID_SEED: &[u8] = b"perpetual_contract_user_id";

#[account]
pub struct PerpetualContract {
    pub owner: Pubkey,
    pub id: u64,
    pub margin: u64,
    pub entry_margin: u64,
    pub entry_price: u64,
    pub last_synced_price: u64,
    pub liquidation_threshold: u64,
    pub asymmetry_parameter: u64, // if long, how much more they gain in upside; if short, how much more they lose in upside
}

impl Display for PerpetualContract {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "PerpetualContract {{ owner: {}, margin: {}, entry_price: {}, liquidation_threshold: {}, asymmetry_parameter: {}, id: {} }}",
            self.owner, self.margin, self.entry_price, self.liquidation_threshold, self.asymmetry_parameter, self.id)
    }
}

#[account]
pub struct UserId { // this struct is simply for managing the user's contract id so that the client can be less statefull (stateless for adding/creating a contract, stateful for closing a contract) 
    pub next_id: u64,
}

impl UserId {
    pub fn bump(&mut self) {
        self.next_id = self.next_id.checked_add(1).unwrap();
    }
}