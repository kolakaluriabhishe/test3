'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export async function login(formData: FormData) {
  const email = formData.get('email') as string
  const password = formData.get('password') as string

  if (!email || !password) {
    redirect('/login?error=Please fill in all fields')
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  if (error) {
    redirect(`/login?error=${encodeURIComponent(error.message)}`)
  }

  revalidatePath('/', 'layout')
  redirect('/dashboard')
}

export async function signup(formData: FormData) {
  const email = formData.get('email') as string
  const password = formData.get('password') as string
  const fullName = formData.get('fullName') as string
  const role = (formData.get('role') as 'doctor' | 'user') || 'user'
  const phone = (formData.get('phone') as string) || ''
  const specialization = (formData.get('specialization') as string) || ''
  const department = (formData.get('department') as string) || ''
  const licenseNumber = (formData.get('licenseNumber') as string) || ''

  if (!email || !password || !fullName) {
    redirect('/signup?error=Please fill in required fields')
  }

  const supabase = await createClient()

  // 1. Sign up user with raw_user_meta_data
  const { data: authData, error: signupError } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: fullName,
        role: role,
      },
    },
  })

  if (signupError) {
    redirect(`/signup?error=${encodeURIComponent(signupError.message)}`)
  }

  if (authData.user) {
    // 2. Create profile entry in public.profiles table
    const { error: profileError } = await supabase.from('profiles').upsert({
      id: authData.user.id,
      role: role,
      full_name: fullName,
      phone: phone || null,
      specialization: role === 'doctor' ? specialization || 'General Practitioner' : null,
      department: role === 'doctor' ? department || 'General Medicine' : null,
      license_number: role === 'doctor' ? licenseNumber || null : null,
      consultation_fee: role === 'doctor' ? 50.00 : 0,
    })

    if (profileError) {
      console.error('Error creating profile:', profileError)
    }
  }

  revalidatePath('/', 'layout')
  redirect('/dashboard')
}
