Pod::Spec.new do |s|
  s.name           = 'LockwordsWidgetInfo'
  s.version        = '1.0.0'
  s.summary        = 'Which Lockwords widgets are on the phone'
  s.description    = 'Asks WidgetKit which Lockwords widgets the learner added (lock screen, home screen).'
  s.author         = 'Lockwords'
  s.homepage       = 'https://github.com/comeback-hamid/lockwords'
  s.license        = 'UNLICENSED'
  s.platforms      = { :ios => '16.0' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.{h,m,swift}'
end
