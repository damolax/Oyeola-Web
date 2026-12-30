export default async function handler(req,res){
  if(req.method!=='GET') return res.status(405).json({error:'Method not allowed'});
  return res.status(200).json({
    backend:'neon',
    databaseConfigured:!!(process.env.SAY_MARVEL_DATABASE_URL||process.env.SAY_MARVEL_NEON_DATABASE_URL),
    storageConfigured:!!(process.env.SAY_MARVEL_STORAGE_ACCESS_KEY_ID&&process.env.SAY_MARVEL_STORAGE_SECRET_ACCESS_KEY),
    storageEndpoint:process.env.SAY_MARVEL_STORAGE_ENDPOINT||null,
    storageBucket:process.env.SAY_MARVEL_STORAGE_BUCKET||null
  });
}