
import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const { data, error } = await supabase
      .from('brand_profiles')
      .select('id, page_name, category, timezone')
      .eq('slug', 'bau-pizza-quynh-luu')
      .single();

    if (error) {
      return NextResponse.json({
        success: false,
        message: error.message
      }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: 'Supabase connected successfully',
      brand: data
    });
  } catch (error) {
    return NextResponse.json({
      success: false,
      message: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}