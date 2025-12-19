import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Market } from "../../target/types/market";
import { assert } from "chai";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { setupAndInitializeMarketWithLiquidity, setupMultipleUsers, ONE } from "./utils";

export async function test_provide_liquidity(program: Program<Market>) {
    const setup = await setupAndInitializeMarketWithLiquidity(program, 100);

    // Table-driven test data for liquidity provision scenarios
    const liquidityTestData = [
        {
            name: "Liquidity Provider 1 - Small Amount",
            collateral: new anchor.BN(100 * ONE), // 100 * 10^6
        },
        {
            name: "Liquidity Provider 2 - Medium Amount", 
            collateral: new anchor.BN(500 * ONE), // 500 * 10^6
        },
        {
            name: "Liquidity Provider 3 - Large Amount",
            collateral: new anchor.BN(1000 * ONE), // 1000 * 10^6
        },
        {
            name: "Liquidity Provider 4 - High Amount",
            collateral: new anchor.BN(250 * ONE), // 250 * 10^6
        }
    ];

    // Create users for each liquidity provision
    const users = await setupMultipleUsers(program, setup, liquidityTestData.length, 2000);

    console.log("Initial liquidity already provided during setup");

    // Now test multiple liquidity provision scenarios
    for (let i = 0; i < liquidityTestData.length; i++) {
        const testData = liquidityTestData[i];
        const user = users[i];
        
        console.log(`Providing liquidity: ${testData.name}...`);
        
        const tx = await program.methods
            .provideLiquidity(testData.collateral)
            .accounts({
                user: user.user.publicKey,
                userTokenAccount: user.userTokenAccount,
                userSharesVault: user.userSharesVaultPda!,
                market: setup.marketPda,
                collateralVault: setup.collateralVaultPda,
                sharesMint: setup.sharesMintPda,
                coinVault: setup.btcVault,
                pcVault: setup.usdVault,
                pcMint: setup.usdMint,
                tokenProgram: TOKEN_PROGRAM_ID,
                systemProgram: anchor.web3.SystemProgram.programId,
            } as any)
            .signers([user.user])
            .rpc();
        
        console.log(`Transaction signature: ${tx}`);

        // Verify the user received shares
        const userSharesVault = await anchor.getProvider().connection.getTokenAccountBalance(user.userSharesVaultPda!);
        assert(userSharesVault.value.amount !== "0", "User should have received shares");
        
        console.log(`${testData.name} provided liquidity successfully`);
    }

    console.log(`All liquidity provision tests completed successfully`);
}
