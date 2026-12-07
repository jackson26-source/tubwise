#!/usr/bin/env ruby
# frozen_string_literal: true
#
# Runs in CI after `npx cap add ios` has generated ios/App/App.xcodeproj.
# Sets bundle ID, manual App Store signing, version + build number,
# iPhone-only, and the export-compliance flag, so nobody has to open Xcode.

require 'xcodeproj'
require 'json'

ROOT = File.expand_path('..', __dir__)
PROJECT_PATH = File.join(ROOT, 'ios/App/App.xcodeproj')
BUNDLE_ID = 'dev.macless.tubwise'
PROFILE_NAME = 'TubWise App Store'
APPLE_TEAM_ID = ENV.fetch('APPLE_TEAM_ID', '8N6W89UUA5')
BUILD_NUMBER = ENV.fetch('BUILD_NUMBER', '1')
APP_VERSION = JSON.parse(File.read(File.join(ROOT, 'package.json'))).fetch('version', '1.0.0')

abort "Xcode project not found at #{PROJECT_PATH}. Run `npx cap add ios` first." unless File.exist?(PROJECT_PATH)

project = Xcodeproj::Project.open(PROJECT_PATH)
app_target = project.targets.find { |t| t.name == 'App' }
abort 'Could not find the "App" target.' unless app_target

app_target.build_configurations.each do |config|
  s = config.build_settings
  s['PRODUCT_BUNDLE_IDENTIFIER'] = BUNDLE_ID
  s['CODE_SIGN_STYLE'] = 'Manual'
  s['CODE_SIGN_IDENTITY'] = 'Apple Distribution'
  s['DEVELOPMENT_TEAM'] = APPLE_TEAM_ID
  s['PROVISIONING_PROFILE_SPECIFIER'] = PROFILE_NAME
  s['CURRENT_PROJECT_VERSION'] = BUILD_NUMBER
  s['MARKETING_VERSION'] = APP_VERSION
  s['TARGETED_DEVICE_FAMILY'] = '1' # iPhone only: no iPad screenshots needed
  s['IPHONEOS_DEPLOYMENT_TARGET'] = '15.0' # StoreKit 2 subscriptions plugin needs iOS 15
end
project.build_configurations.each { |c| c.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '15.0' }

project.root_object.attributes['TargetAttributes'] ||= {}
project.root_object.attributes['TargetAttributes'][app_target.uuid] ||= {}
project.root_object.attributes['TargetAttributes'][app_target.uuid]['ProvisioningStyle'] = 'Manual'
project.root_object.attributes['TargetAttributes'][app_target.uuid]['DevelopmentTeam'] = APPLE_TEAM_ID
project.save

# The subscriptions plugin (StoreKit 2) needs iOS 15, so raise the CocoaPods platform too.
podfile_path = File.join(ROOT, 'ios/App/Podfile')
if File.exist?(podfile_path)
  podfile = File.read(podfile_path).sub(/platform :ios, '[\d.]+'/, "platform :ios, '15.0'")
  File.write(podfile_path, podfile)
end

info_plist_path = File.join(ROOT, 'ios/App/App/Info.plist')
plist = Xcodeproj::Plist.read_from_path(info_plist_path)
plist['CFBundleDisplayName'] = 'TubWise'
plist['ITSAppUsesNonExemptEncryption'] = false
plist['UIRequiresFullScreen'] = true
# The volume tool lets owners trace a photo of their pool or tub. iOS requires these
# explanations before showing the photo picker or camera.
plist['NSPhotoLibraryUsageDescription'] = 'Pick a photo of your pool or hot tub to trace its outline and work out the volume.'
plist['NSCameraUsageDescription'] = 'Take a photo of your pool or hot tub to trace its outline and work out the volume.'
plist['UISupportedInterfaceOrientations'] = ['UIInterfaceOrientationPortrait']
plist.delete('UISupportedInterfaceOrientations~ipad')
Xcodeproj::Plist.write_to_path(plist, info_plist_path)

puts "Configured #{BUNDLE_ID} v#{APP_VERSION} (#{BUILD_NUMBER}), profile '#{PROFILE_NAME}', team #{APPLE_TEAM_ID}"
