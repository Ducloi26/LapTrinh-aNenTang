
import { supabase } from "../config/supabase";

export async function testSupabaseConnection() {
  const { data, error } = await supabase
    .from("moods")
    .select("id, label")
    .limit(5);

  if (error) {
    console.error("Supabase error:", error.message);
    return false;
  }

  console.log("Kết nối Supabase thành công!");
  console.log(data);

  return true;
}
