/* confetti_ — games2forced.js (games4)
   The demo's worked-out games for slots and craps (?demo=1&big=1 and ?demo=1&cap=1): a game number and its two seeds
   each, found beforehand because nothing the player chooses changes where reels stop or how dice fall. gamesdemo2.js
   gives the commit of the server's seed before the bet as always, and Fair? checks these like any other game.
   (Written by the page builder's tool from the machines in gamesmath2.js; when the machines change it is made again.) */
window.ConfettiGames2Forced = {"slots":{"big":{"0":[
  {"gameId":20001,"serverSeed":"0x4dfcbb507a945f93771a5b5549aeb5afccd318f3bd489314ef99ab746024b435","playerSeed":"0x558946064bf1f2c20277049ec28be068254615682550bc90795fa662673fec1f"},
  {"gameId":20002,"serverSeed":"0xde80688aa50498bbd4bbf7112072ab8f8cee661f940c40591bda88103e7fee6c","playerSeed":"0x94204e2a253319f33e569ebca51d223ac5651d1359df739cc6ba230ec6978821"},
  {"gameId":20003,"serverSeed":"0x1177931dcef5c2a1e61e6a77c9f0e5443b45078acde4c352922111ad978b00e8","playerSeed":"0xd4e0b1b7205ae6c3f94162ab345713516b8981d49b5783830c29e6ee809f8d5a"}],"1":[
  {"gameId":20011,"serverSeed":"0xa516678468dc5a5360f1e2480049f1785b34308d246e5c58b49ed3f367fe4e78","playerSeed":"0xf424563348c8103bcb6601a55f198499e7ab89a58c0844993b624d6d9e507259"},
  {"gameId":20012,"serverSeed":"0xa8287bf7fd27b6b6983bf52623dfa6ad422d2b3b1de13761133a5bf76221fe52","playerSeed":"0x8b5e52500f45c3fd71ad092e64f56ef21c58a3b293e7fba83068387d8fb983c6"},
  {"gameId":20013,"serverSeed":"0xb114a7bf9a6165a686b9ba73ebf3d3c0e9f5ad1fdf1d78812ac4dad8d320d1db","playerSeed":"0x895fe18c0f710cd07540911f8b51b6c944dc0be06f39fcd1a4b81ee2bebb8c6e"}],"2":[
  {"gameId":20021,"serverSeed":"0x715df7599280c29a3945f3a682d70073399d6113cc7035bbef2510eceee56e9c","playerSeed":"0xbc2e2414711c2a0a9f3590ddcab7fe2bf74033e6abf4a65551cd413a75be7034"},
  {"gameId":20022,"serverSeed":"0x749a1624620f6c2c9d432231b4fcc4fe7386956ad19dc69e0c7b4025e2d5f233","playerSeed":"0x2f153a6de8260a2e1c64124571a031dbe658b5c622c4506f46707186afce3a7f"},
  {"gameId":20023,"serverSeed":"0x1fe098566f74a1d3fec33f0084d245da76bc1a1cecdf0e86eab1e7e898de3e9b","playerSeed":"0xcf9242c47bf0c1294db2242f131ef3edae02930962095bd553ef3eedd3dc0169"}]},"cap":{"0":[
  {"gameId":21001,"serverSeed":"0x2145866a81abe8ceb30fca0b079a213905843e342db2593105d094f6ce6c5471","playerSeed":"0x8ee98227a467db4adf99fd78a3cbdd2e3aeba366e7361bf80e73a05f49f3b4bd"},
  {"gameId":21002,"serverSeed":"0xff793fef59e6eb91b19f80d10c6a0a0ae74134d651f8e80ca1cbf40ab0e1d793","playerSeed":"0x3cbfac17dbf3719d6c01d286c590af9d133a83748dfc5178a208575ecaaa53f1"},
  {"gameId":21003,"serverSeed":"0xc33f1b3d85144924da391f3889376899f0e2fe76f67df86bde49341883e89efc","playerSeed":"0x267e128131e3099d55b40d3348e5666d01b0379eefecebaee796c02d5cc2d0c5"}],"1":[
  {"gameId":21011,"serverSeed":"0x0520c024e78913d78cf4506fa4c1357f0616920b1ea370c794f124f02dc8a9ca","playerSeed":"0x85e6c9cd50924b750f9a03942c41e17a80c999675cc3b6845ae87e03988dd27b"},
  {"gameId":21012,"serverSeed":"0xb839157b1d334fd1692ac7a30219e2de19c544c519e69d2dcb4b5719e02fa9f1","playerSeed":"0x5a05d12ddeb064ae63842d85a947169d80c1a67ec469e564bfa8c857550f3534"},
  {"gameId":21013,"serverSeed":"0x6e809fc6173daf9de5945df13d37bb92056e977a80e6d566b27ad3f21ffaf21b","playerSeed":"0x77f9ff164c4db7be221206e574bfa8b1a8c2ef1b86e9811d556248dad2a05d97"}],"2":[
  {"gameId":21021,"serverSeed":"0xb99f4233b0b9a15c29fa75363a82975397b3f3c485811d7f4a723875fae2d008","playerSeed":"0x4b349c02023bb6afa88db98edea4071b3e63d048b1181a644693b2e5ca11b7e1"},
  {"gameId":21022,"serverSeed":"0x5309358ce0d839f9601e14aedecffa71fccb9dcd3df79e6c57ae7378079da264","playerSeed":"0x28f2bfa5638f3616dee8a541aaa00ab3c697f850e803c68903d25fda99dd9096"},
  {"gameId":21023,"serverSeed":"0x4823fb2a749ab072079dd08b459abf42a2c1a439b700b2bd92fa2384f687a800","playerSeed":"0x85b11cd9a0e175521baaf5087516f06bf8f52f8f76650adeda325e37094d9f58"}]}},"craps":{"big":[
  {"gameId":23001,"serverSeed":"0xde2f41f7d1855060765634e388ea97bbb2b46514b9df42d3412a53f7efbceaaf","playerSeed":"0x22ebf883e151b776dbe74642ca65073a3dbfea4a14761864950aa391d30d6c12"},
  {"gameId":23002,"serverSeed":"0x7672ac6f9fab8ea4273ce12db00b6f682660f2b1e026bddbb9d65d8c8aa9c4c2","playerSeed":"0x8e937f342595702812f30fb31abf7979b462b0ccb4b2780b256107cef09510fb"},
  {"gameId":23003,"serverSeed":"0x2b3e5e30ebe7a457333e9f76639faa7067269d93912c3adfd3b1107a4118b95b","playerSeed":"0x5efb9c40709b245d923d4d6387d378b6b020670ecfdfe18fc9630cea5e276440"}],"cap":[
  {"gameId":24001,"serverSeed":"0xb6c1dd4074ef316a5f7480ccec6e835f4c77da67e2f3e832f0b0db283f19a9e2","playerSeed":"0x135fec004d40a9fb9b915e60017d308be7026bf8089da5eeadf41b29f5ad634c"},
  {"gameId":24002,"serverSeed":"0x648111b0ca79b763560cf2eaf5bb0628e374b1d219946034300931060b3c6bad","playerSeed":"0xe733ffa6099093fa91759fe06f528316ad1c674d6701aaeef980ce6ac48526f5"},
  {"gameId":24003,"serverSeed":"0xd6ff69d955dd340d804d2d79c447a643eb959e0b039b8d62943e699cc7d8e2a9","playerSeed":"0x390ba042ed24e21a7bb1921f31a4c75f62e6ba4d4984e2d7cec4dc61acbf915c"}]}};
